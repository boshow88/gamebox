'use strict';
// 射氣球攤。座標同 night-rings.js：公尺，+x 從路緣往店內，+z 沿街前進，y 向上，左側由 place(-1) 鏡射。
// 最大獎的翼龍娃娃在 plush.js（NightPtero），由 Blender 匯出。改尺寸請改 SPEC，改造型請改各部件。
const NightBalloon=(()=>{
    const SPEC={
        id:'balloon', name:'射氣球', front:2.55, back:4.86,
        start:.40, end:4.84,                                          // 沿街範圍（棚另外各出 0.15）
        counter:{z1:3.30, depth:.50, top:1.0},
        podium:{z0:3.30, z1:4.70, depth:1.62, top:1.0},               // 大獎展示台
        steps:{x:.86, z:3.40, width:.74, rise:.27, run:.37, low:.10}, // 大獎旁的小獎階梯架
        prize:{x:.42, z:4.10, scale:1.02, yaw:.80, drum:.26},
        board:{z0:.56, z1:4.68, y0:.96, y1:2.40, cols:13, rows:5, depth:.40},
        roof:{eave:2.98, ridge:3.62, over:.22, side:.17, drop:.20},
        guns:[.98,1.76,2.54],
        vendor:{x:1.40, y:1.80, z:2.05, yaw:.78}
    };
    const PARTS={roof:'棚頂',sign:'氣球招牌',board:'氣球牆',shelf:'小獎品',prize:'最大獎 翼龍',guns:'空氣槍',
        lights:'燈',decor:'打氣筒與備用氣球',vendor:'攤主'};
    const plum='6a4a9e', deep='3c2a5c', cream='ffe9c4', wood='e9b27a', trim='5a2f4a';
    // 避開金色與橘色，以免和拾取物、大獎混在一起。
    const RUBBER=['e2485a','4b83d8','f59ab8','45b39a','fff0dc'];
    const POPPED=new Set(['2,1','5,3','7,0','8,2','4,4','10,3']);

    // 一顆灌飽的氣球：水滴形、打結的尾巴、一小塊反光。
    const DROP=[[-1.13,.10,null,.66],[-.68,.66,null,.80],[-.16,.97,null,.94],[.38,.94,null,1.02],[.80,.60,null,1.07],[1,0]];
    const BLOB=[[-1.13,.10,null,.68],[-.36,.94,null,.90],[.52,.88,null,1.03],[1,0]];
    // half 只畫朝路的那一面，給背後有板子的氣球牆用，可少一半面數。
    function balloon(g,x,y,z,r,hex,far,half){
        if(half){
            const rows=far?BLOB:DROP, n=far?2:6, open=far?Math.PI:3.5;
            const at=(i,[h,w,,light=1])=>{
                const a=Math.PI-open/2+open*i/n, c=Math.cos(a), q=Math.sin(a);
                return [x+r*w*c,y+h*r*1.12,z+r*w*q,(.89-.065*c-.052*q)*light,w*c,h,w*q];
            };
            for(let j=0;j<rows.length-1;j++)for(let i=0;i<n;i++){
                const top=rows[j+1][1]?at(i,rows[j+1]):null, a=at(i,rows[j]), b=at(i+1,rows[j]), c=at(i+1,rows[j+1]);
                g.face(c,b,a,top,hex,null,far?0:-1);
            }
        }else if(far)return g.ball(x,y,z,r*.95,r*1.08,r*.95,hex,5);
        else g.lathe(x,y,z,r,r*1.12,r,DROP,hex,16,'round');
        if(far)return;
        const k=y-r*1.27, d=r*.17;
        g.face([x,k+d*1.1,z],[x-d,k-d*.4,z-d*.7],[x-d*.7,k-d*.4,z+d],null,hex,null,0,.72);
        const at=(u,v)=>{                                              // 反光貼在朝路口、偏上的球面上
            const a=.72+u*.17, b=.62+v*.24, c=Math.cos(b)*1.03;
            return [x-r*c*Math.cos(a),y+r*1.12*Math.sin(b)*1.02,z-r*c*Math.sin(a)];
        };
        g.face(at(-1,.2),at(0,1),at(1,-.2),at(0,-1),'fffaf2',null,0);
    }
    // 沿著軸線畫的方塊，給槍身用。a、b 是兩端中心，w 是寬，h 是高 [起,迄]，drop 是下緣往下的量。
    function bar(g,a,b,w,ha,hb,hex,shade=1){
        const dx=b[0]-a[0], dz=b[2]-a[2], n=Math.hypot(dx,dz), sx=-dz/n*w/2, sz=dx/n*w/2;
        const c=(p,s,h)=>[p[0]+sx*s,p[1]+h,p[2]+sz*s];
        const quad=(p,q,r,s,v)=>g.face(p,q,r,s,hex,null,.25,v*shade);
        const [al,ah]=ha,[bl,bh]=hb;
        quad(c(a,-1,ah),c(b,-1,bh),c(b,1,bh),c(a,1,ah),1.08);
        quad(c(a,-1,ah),c(b,-1,bh),c(b,-1,bl),c(a,-1,al),.90);
        quad(c(a,1,ah),c(b,1,bh),c(b,1,bl),c(a,1,al),.78);
        quad(c(a,-1,ah),c(a,1,ah),c(a,1,al),c(a,-1,al),.86);
        quad(c(b,-1,bh),c(b,1,bh),c(b,1,bl),c(b,-1,bl),.74);
        quad(c(a,-1,al),c(b,-1,bl),c(b,1,bl),c(a,1,al),.6);
    }
    // 木托空氣槍，槍口朝氣球牆，架在小木叉上。
    function gun(g,F,z,turn,far){
        const y=SPEC.counter.top+.135, p=t=>[F-.10+t*Math.cos(turn),y,z+t*Math.sin(turn)];
        if(far){bar(g,p(0),p(.36),.055,[-.05,.05],[-.03,.04],'8f4f2c');bar(g,p(.36),p(.80),.035,[-.01,.03],[-.01,.03],'4a4560');return;}
        bar(g,p(0),p(.20),.044,[-.085,.030],[-.034,.030],'9a5630');     // 槍托
        bar(g,p(-.014),p(0),.046,[-.088,.032],[-.088,.032],'3a2f45');   // 橡膠底板
        bar(g,p(.20),p(.29),.040,[-.045,.024],[-.030,.028],'8a4b2a');   // 握把
        bar(g,p(.29),p(.47),.044,[-.018,.040],[-.018,.040],'57526e');   // 機匣
        bar(g,p(.41),p(.64),.042,[-.036,.006],[-.026,.006],'a8623a');   // 護木
        g.stick([...p(.45).slice(0,1),y+.020,p(.45)[2]],[p(.86)[0],y+.020,p(.86)[2]],.0135,'4a4560',7);
        g.stick([p(.835)[0],y+.020,p(.835)[2]],[p(.87)[0],y+.020,p(.87)[2]],.020,'e2485a',7); // 紅色槍口
        for(const t of [.36,.82])g.stick([p(t)[0],y+.03,p(t)[2]],[p(t)[0],y+.062,p(t)[2]],.006,'3a2f45',4);
        g.stick([p(.265)[0],y-.026,p(.265)[2]],[p(.32)[0],y-.062,p(.32)[2]],.0055,'3a2f45',4); // 扳機護弓
        g.stick([p(.32)[0],y-.062,p(.32)[2]],[p(.365)[0],y-.018,p(.365)[2]],.0055,'3a2f45',4);
        for(const s of [-1,1]){                                         // 木叉
            const [x,,q]=p(.52);
            g.stick([x,SPEC.counter.top,q+s*.052],[x,y+.012,q+s*.026],.011,'d9a066',5);
        }
        g.box(p(.52)[0]-.03,SPEC.counter.top,z+.52*Math.sin(turn)-.085,.06,.016,.17,'d9a066');
        // 防止拿走的彈簧繩
        let last=null;
        for(let i=0;i<=7;i++){
            const t=i/7, q=[F-.02+.03*Math.sin(t*9),SPEC.counter.top+.012+.075*t*t,z+.17-.15*t];
            if(last)g.stick(last,q,.0055,'45b39a',4);
            last=q;
        }
    }

    // Blender 匯出的娃娃。y 是坐著的平面，朝向和其他攤主相同：正面是 (-sin yaw, -cos yaw)。
    function plush(g,x,y,z,yaw,scale,far=false){
        const model=NightPtero[far?'Far':'Near'], {points,faces}=NightGeometry.readMesh(model,{full:220,normal:true});
        const co=Math.cos(yaw), si=Math.sin(yaw);
        const turn=([u,h,d])=>[co*u-si*d,h,-si*u-co*d];
        const verts=points.map(({xyz,normal,light})=>{
            const q=turn(xyz);
            return [x+q[0]*scale,y+q[1]*scale,z+q[2]*scale,light*1.06,...turn(normal)];
        });
        for(const [a,b,c] of faces){
            const [hex,round]=model.materials[points[a].slot];
            g.face(verts[a],verts[b],verts[c],null,hex,null,round&&!far?-1:0);
        }
    }

    // 四坡尖頂，兩段斜面往內凹，像廟會的帳篷。
    function roof(g,F,B,wide){
        const {eave,ridge,over,side,drop}=SPEC.roof, {start,end}=SPEC;
        const x0=F-over, x1=B+.03, z0=start-side, z1=end+side, mid=(x0+x1)/2, inset=1.12;
        const colors=[plum,cream], n=wide?8:14, m=wide?4:6;   // wide: fewer, broader stripes
        const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
        // 中段比直線低 7 公分，形成弧度。
        const waist=(a,b)=>{const q=lerp(a,b,.5);q[1]-=.07;return q;};
        const strip=(a,b,c,d,hex,shade)=>{                              // a、b 在簷口，c、d 在屋脊
            const p=waist(a,d), q=waist(b,c);
            g.face(p,q,b,a,hex,null,.3,shade);
            g.face(d,c,q,p,hex,null,.3,shade*1.06);
        };
        const top=t=>[mid,ridge,z0+inset+(z1-z0-2*inset)*t];
        for(let i=0;i<n;i++){
            const a=i/n, b=(i+1)/n, za=z0+(z1-z0)*a, zb=z0+(z1-z0)*b;
            strip([x0,eave,za],[x0,eave,zb],top(b),top(a),colors[i%2],1);
            strip([x1,eave,za],[x1,eave,zb],top(b),top(a),colors[i%2],.72);
        }
        for(const [z,t,shade] of [[z0,0,.92],[z1,1,.68]])for(let i=0;i<m;i++){
            const a=x0+(x1-x0)*i/m, b=x0+(x1-x0)*(i+1)/m;
            strip([a,eave,z],[b,eave,z],top(t),top(t),colors[(i+1)%2],shade);
        }
        // 垂邊：每格一個圓弧，下緣滾奶油色邊。
        const valance=(at,a0,a1,count,shade,shift)=>{
            for(let i=0;i<count;i++){
                const a=a0+(a1-a0)*i/count, w=(a1-a0)/count, hex=colors[(i+shift)%2], hem=(i+shift)%2?plum:cream;
                const low=k=>eave-drop*.45-drop*.55*Math.sin(Math.PI*k/5);
                for(let k=0;k<5;k++){
                    const u=a+w*k/5, v=u+w/5;
                    g.face(at(u,eave),at(v,eave),at(v,low(k+1)),at(u,low(k)),hex,null,0,shade);
                    g.face(at(u,low(k)),at(v,low(k+1)),at(v,low(k+1)-.022),at(u,low(k)-.022),hem,null,0,shade*.95);
                }
            }
        };
        valance((t,y)=>[x0-.004,y,t],z0,z1,n,1,0);
        valance((t,y)=>[t,y,z0-.004],x0,x1,m,.9,1);
        g.box(x0-.02,eave-.012,z0-.02,.035,.035,z1-z0+.04,trim);
        g.box(x0,eave-.012,z0-.02,x1-x0,.035,.035,trim);
        g.stick([mid,ridge+.005,z0+inset-.05],[mid,ridge+.005,z1-inset+.05],.028,trim,6);
        for(const z of [z0+inset,z1-inset]){
            g.ball(mid,ridge+.06,z,.055,.055,.055,cream,9);
            g.stick([mid,ridge+.10,z],[mid,ridge+.34,z],.008,trim,4);
            g.face([mid,ridge+.34,z],[mid,ridge+.20,z],[mid-.21,ridge+.27,z-.05],null,'e2485a',null,0);
        }
    }
    // 三顆立體氣球，正面各寫一個字。左側攤位鏡射，字序跟著反過來才能由左讀到右。
    const WORDS=['She','Qi','Qiu'], WORD_COLORS=['d23f50','3b6fc4','2f9680'];
    function sign(g,F,side,far){
        const z=SPEC.start-.20;
        g.stick([F-.20,3.03,z+.03],[F+1.34,3.03,z+.03],.018,trim,6);
        WORDS.forEach((word,i)=>{
            const slot=side<0?2-i:i, x=F+.02+slot*.55, y=3.58+(i===1?.075:0), rx=.262, ry=.305, hex=WORD_COLORS[i];
            const rings=far?2:3, n=far?10:18;
            const at=(r,k,back)=>{
                const a=2*Math.PI*k/n, u=r*Math.cos(a), v=r*Math.sin(a), depth=Math.sqrt(Math.max(0,1-r*r));
                const taper=1-(v<0?.10*v*v:0);                          // 下半部略收，像氣球
                const p=[x+rx*u*taper,y+ry*v,z+(back?.10:-.10)*depth,.97+.10*v-.05*(1-depth)];
                if(!back)p.uv=[(side<0?-u:u)*.5+.5,.5-v*.5];
                return p;
            };
            for(let r=0;r<rings;r++)for(let k=0;k<n;k++){
                const a=Math.sin(Math.PI/2*r/rings), b=Math.sin(Math.PI/2*(r+1)/rings);
                g.face(at(b,k),at(b,k+1),at(a,k+1),r?at(a,k):null,'ffffff','balloon'+word,0);
                if(!far)g.face(at(b,k,1),at(b,k+1,1),at(a,k+1,1),r?at(a,k,1):null,hex,null,0,.7);
            }
            g.face([x,y-ry+.01,z],[x-.045,y-ry-.055,z-.02],[x+.045,y-ry-.055,z-.02],null,hex,null,0,.8);
            g.stick([x,y-ry-.05,z],[x+(1-slot)*.05,3.04,z+.03],.007,cream,4);
        });
    }
    // less: fewer and bigger balloons, and room between the small prizes.
    // sorted: the same five colours, two or three columns of each, instead of mixed.
    const SORTED=['e2485a','f59ab8','fff0dc','45b39a','4b83d8'];
    function wall(g,B,far,less,sorted){
        const {z0,z1,y0,y1,depth}=SPEC.board, x=B-depth, cols=less?10:SPEC.board.cols, rows=less?4:SPEC.board.rows;
        g.box(x+.07,.10,z0-.06,depth-.17,y0-.10,z1-z0+.12,'4b3570');      // 下方裙板
        g.box(x+.07,y0-.04,z0-.06,.10,y1-y0+.08,z1-z0+.12,deep);
        // 外框與每排的木條，氣球一顆一顆卡在中間。
        for(const y of [y0-.075,y1+.02])g.box(x-.05,y,z0-.10,.14,.055,z1-z0+.20,wood,far?null:'wood');
        for(const z of [z0-.11,z1+.06])g.box(x-.05,y0-.075,z,.14,y1-y0+.15,.055,wood);
        const dz=(z1-z0)/cols, dy=(y1-y0)/rows;
        for(let j=1;j<rows;j++)g.box(x+.035,y0+j*dy-.012,z0-.05,.035,.022,z1-z0+.10,'b98352',null,0);
        for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
            const z=z0+(i+.5)*dz, y=y0+(j+.5)*dy, hex=sorted?SORTED[Math.floor(i*5/cols)]:RUBBER[(i+j*2)%5];
            if(POPPED.has(i+','+j)){
                // 被打破的：只剩釘子上一小片橡皮。
                if(!far){
                    g.face([x+.05,y+.06,z-.03],[x+.05,y+.05,z+.045],[x+.05,y-.065,z+.012],[x+.05,y-.02,z-.05],hex,null,0,.8);
                    g.ball(x+.045,y+.045,z,.012,.012,.012,cream,5);
                }
                continue;
            }
            const r=(less?.166:.128)+.006*((i*5+j*3)%3-1);                           // 大小略有差別
            balloon(g,x+.005,y+.012,z,r,hex,far,true);
        }
    }
    // 小獎品：小熊、小兔、小鴨、企鵝，禮盒只放一兩個點綴。turn=0 面向馬路，轉到 1 左右面向跑來的玩家。
    const ORB=[[-1,0,null,.60],[-.62,.79,null,.74],[.02,1,null,.92],[.66,.75,null,1.04],[1,0]];
    function toy(g,x,y,z,kind,hex,turn,far){
        const co=Math.cos(turn), si=Math.sin(turn);
        const at=(d,h,s)=>[x+d*co-s*si,y+h,z+d*si+s*co];              // d 往後、h 往上、s 往旁
        const orb=(d,h,s,r,tall,color)=>far?g.ball(...at(d,h,s),r,tall,r,color,5)
            :g.lathe(...at(d,h,s),r,tall,r,ORB,color,8,'round');
        const dot=(d,h,s,r,tall,color,n=5)=>g.ball(...at(d,h,s),r,tall,r,color,n);
        // 眼睛和鼻子只有一公分，貼一片就夠。
        const mark=(d,h,s,w,t)=>{for(const k of [-1,1])                // 上下兩片拼成六角形，看起來才圓
            g.face(at(d,h,s-w),at(d,h+k*t,s-w*.5),at(d,h+k*t,s+w*.5),at(d,h,s+w),'352536',null,0);};
        const eyes=(d,h,s)=>{for(const k of [-1,1])mark(d,h,k*s,.013,.016);};
        if(kind==='gift'){
            g.box(x-.09,y,z-.09,.18,.15,.18,hex);
            g.box(x-.094,y,z-.020,.188,.155,.040,cream);
            g.box(x-.020,y,z-.094,.040,.155,.188,cream);
            if(!far)for(const s of [-1,1])dot(0,.172,s*.030,.028,.020,cream,6);
        }else if(kind==='duck'){
            orb(0,.075,0,.092,.078,hex);orb(-.050,.185,0,.066,.064,hex);
            if(far)return;
            dot(-.118,.176,0,.030,.014,'e8743c',6);
            eyes(-.115,.203,.028);
        }else if(kind==='penguin'){
            orb(0,.120,0,.092,.122,hex);
            orb(-.030,.098,0,.070,.088,'fff6e6');                      // 白肚子
            if(far)return;
            dot(-.098,.160,0,.024,.013,'f0a040',6);
            eyes(-.082,.185,.032);
            for(const s of [-1,1]){dot(.005,.110,s*.092,.022,.055,hex);dot(-.055,.012,s*.040,.034,.014,'f0a040');}
        }else{
            // 小熊和小兔子共用坐著的身體，只差耳朵。
            orb(0,.060,0,.076,.064,hex);orb(-.010,.172,0,.080,.074,hex);
            for(const s of [-1,1])kind==='bunny'?dot(.004,.275,s*.034,.021,.062,hex,far?4:7)
                :dot(.002,.238,s*.060,.028,.028,hex,far?4:7);
            if(far)return;
            dot(-.076,.156,0,.028,.021,cream,7);
            mark(-.107,.162,0,.012,.009);
            eyes(-.090,.188,.034);
            for(const s of [-1,1])dot(-.068,.028,s*.044,.030,.026,cream);       // 腳掌
        }
    }
    const [red,blue,pink,green]=RUBBER, duck='f7d65a', sky='a9cfe8';
    // 氣球牆上方一排。
    const ROW=[['duck',duck],['bunny',pink],['penguin',blue],['bear',sky],['gift',red],
        ['bunny',cream],['duck',duck],['penguin',green],['bear',pink]];
    function shelf(g,B,far,less){
        const {z0,z1,y1,depth}=SPEC.board, y=y1+.075, x=B-depth+.10;
        g.box(x-.16,y-.004,z0-.10,.36,.03,z1-z0+.20,wood,far?null:'wood');
        ROW.forEach(([kind,hex],i)=>{if(!less||i%2===0)toy(g,x,y+.026,z0+.22+i*.46,kind,hex,0,far);});
    }
    // 大獎旁邊的階梯架，三層各三個，跑過來時看得到。路邊再擺兩個。
    const STEPS=[[['bear',pink],['penguin',blue],['duck',duck]],[['bunny',cream],['bear',sky],['gift',red]],
        [['penguin',green],['duck',duck],['bunny',pink]]];
    function steps(g,F,far,less){
        const {x,z,width,rise,run,low}=SPEC.steps, base=SPEC.podium.top;
        STEPS.forEach((list,i)=>{
            const top=base+low+i*rise;
            g.box(F+x,base,z+i*run,width,top-base,run,plum);
            g.box(F+x-.012,top,z+i*run-.012,width+.024,.022,run+.012,cream,null,.2);
            (less?[list[0],list[2]]:list).forEach(([kind,hex],k,all)=>toy(g,F+x+width*(k+.5)/all.length,top+.022,z+(i+.5)*run,kind,hex,1.05,far));
        });
        toy(g,F+.13,base,SPEC.podium.z0+.25,'duck',duck,.55,far);
        if(!less)toy(g,F+.12,base,SPEC.podium.z1-.10,'bear',sky,.45,far);
    }
    function counter(g,F,B,far){
        const {counter:c,podium:p,start}=SPEC, front=F, len=p.z0-start, h=c.top-.06;
        g.box(F-.03,.082,start-.03,B-F+.03,.012,SPEC.end-start+.06,'4b3058');
        g.box(front,.095,start,c.depth,h-.095,len,'7d5a52','wood');
        g.box(front-.07,h,start-.05,c.depth+.14,.06,len+.05,wood,far?null:'wood');
        g.box(front-.074,h-.032,start-.05,.02,.036,len+.05,plum);
        // 前板：紫、米白相間，畫著小氣球。
        const n=6, w=(len-.10)/n;
        for(let i=0;i<n;i++){
            const z=start+.05+i*w;
            g.box(front-.022,.15,z+.012,.024,h-.22,w-.024,i%2?cream:plum,null,.35);
            if(far||i===2||i===3)continue;
            const hex=i%2?RUBBER[[3,0,1][i>>1]]:RUBBER[[4,2,4][i>>1]], cy=.60, cz=z+w/2, x=front-.0245;
            const ring=k=>{const a=k*Math.PI/6;return [x,cy+.135*Math.sin(a),cz+.108*Math.cos(a)*(Math.sin(a)<0?.94:1)];};
            for(let k=0;k<12;k++)g.face([x,cy,cz],ring(k),ring(k+1),null,hex,null,0);
            g.face([x,cy-.125,cz],[x,cy-.165,cz-.028],[x,cy-.165,cz+.028],null,hex,null,0);
            g.stick([x,cy-.16,cz],[x,cy-.32,cz+.03],.005,i%2?plum:cream,3);
        }
        g.wall(front-.032,.40,start+.05+2*w+.02,2*w-.04,.36,'balloonWin');
        // 大獎展示台：高度同檯面，米白台面、紫色立面，正對路口那側掛獎牌。
        g.box(front,.095,p.z0,p.depth,p.top-.155,p.z1-p.z0,plum);
        for(const y of [.15,.84])g.box(front-.012,y,p.z0-.004,p.depth+.02,.035,p.z1-p.z0+.016,cream,null,.2);
        g.box(front-.07,p.top-.06,p.z0,p.depth+.12,.06,p.z1-p.z0+.05,cream);
        if(!far)for(let i=0;i<3;i++){                                    // 立面的星星
            const x=front-.004, cy=.50, cz=p.z0+.25+i*.45, r=i===1?.15:.10;
            for(let k=0;k<5;k++){
                const q=(j,s)=>{const a=Math.PI/2+j*Math.PI/5;return [x,cy+r*s*Math.sin(a),cz+r*s*Math.cos(a)];};
                g.face([x,cy,cz],q(2*k-1,.45),q(2*k,1),q(2*k+1,.45),cream,null,0);
            }
        }
    }
    function posts(g,F,B){
        const {start,end,counter:c,roof:r}=SPEC;
        for(const z of [start+.02,end-.10]){
            const y=z<1?c.top:.095;
            g.box(F+.03,y,z,.07,r.eave-y,.07,trim);
            g.box(B-.17,.10,z,.07,r.eave-.10,.07,trim);
        }
    }
    function prize(g,F,far){
        const {x,z,scale,yaw,drum}=SPEC.prize, y=SPEC.podium.top;
        g.drum(F+x,y,z,.37,drum*.55,plum,far?8:20);
        g.drum(F+x,y+drum*.55,z,.32,drum*.45,cream,far?8:20);
        if(!far)g.contact(F+x,y+drum+.001,z,.25,.25,cream,1.04);
        plush(g,F+x,y+drum,z,yaw,scale,far);
    }
    function prizeSign(g,F){
        // 立在娃娃腳前，正對跑者。掛高會被近端的棚緣遮住。
        const z=SPEC.podium.z0+.035, x=F-.01, y=SPEC.podium.top, w=.80, h=.265;
        g.box(x-.014,y,z,w+.028,h+.014,.03,trim);
        g.panel(x,y+.004,z-.004,w,h,'balloonPrize');
    }
    function tools(g,F,far,less){
        const y=SPEC.counter.top;
        SPEC.guns.forEach((z,i)=>{
            if(!far)g.box(F-.03,y,z-.24,.46,.008,.50,deep,null,0);       // 軟墊
            gun(g,F,z,[.05,-.04,.07][i],far);
            if(far||less)return;
            g.lathe(F+.30,y+.008,z+.30,.062,.032,.062,[[0,.7,null,.8],[1,1],[1,.86,'8f93a8',.8],[.35,.6,'8f93a8',.7]],'c9ccd8',10);
            for(let k=0;k<5;k++)g.ball(F+.30+.026*Math.cos(k*1.26),y+.034,z+.30+.026*Math.sin(k*1.26),.011,.011,.011,k%2?'e2485a':cream,5);
        });
        // 近端的價目牌，正對跑者。
        g.box(F+.115,y,.425,.46,.25,.022,trim);
        g.panel(F+.125,y+.01,.421,.44,.23,'balloonPrice');
    }
    function decor(g,F,far){
        const z=5.16;
        // 遠端路邊：打氣筒、一箱備用氣球，柱子上綁三顆灌好的。
        g.box(F+.10,.083,z-.12,.42,.30,.42,'b98352','wood');
        g.box(F+.085,.35,z-.135,.45,.035,.45,wood);
        if(!far)for(let i=0;i<7;i++)g.ball(F+.21+(i%3)*.10,.40,z-.02+Math.floor(i/3)*.11,.055,.028,.050,RUBBER[i%5],6);
        const px=F-.13;
        g.box(px-.09,.083,z-.05,.18,.022,.10,'57526e');
        g.drum(px,.10,z,.048,.36,'4b83d8',far?6:12);
        g.stick([px,.46,z],[px,.60,z],.012,'c9ccd8',6);
        g.stick([px,.60,z-.085],[px,.60,z+.085],.017,trim,6);
        if(!far){
            g.drum(px,.40,z,.052,.03,cream,12);
            let last=[px,.13,z+.045];
            for(let i=1;i<=6;i++){const t=i/6,q=[px+.23*t,.13+.30*t*t-.06*Math.sin(Math.PI*t),z+.045+.05*Math.sin(3*t)];g.stick(last,q,.010,'3a2f45',5);last=q;}
        }
        const post=[F+.065,1.62,SPEC.end-.06];
        [[-.12,2.18,.30,1],[.20,2.26,.36,0],[.05,2.50,.42,3]].forEach(([dx,y,dz,c])=>{
            const q=[post[0]+dx,y,post[2]+dz];
            balloon(g,...q,.155,RUBBER[c],far);
            g.stick([q[0],y-.20,q[2]],post,.005,cream,3);
        });
    }
    function lights(g,F,far){
        g.box(F+.42,2.90,.95,.115,.08,2.6,trim);
        g.box(F+.435,2.865,.98,.085,.04,2.54,'fff5c8',null,.24);
        g.halo(F+.47,2.88,.90,.42);
        if(far)return;
        for(let i=0;i<9;i++)g.ball(F-.17,2.765,SPEC.start+.02+i*.55,.030,.036,.030,'fff1b8',7);
    }
    function vendor(g,F,far){
        if(typeof NightCatalog==='undefined')return;
        const {x,y,z,yaw}=SPEC.vendor, co=Math.cos(yaw), si=Math.sin(yaw);
        const p=(u,h,d)=>[F+x+co*u-si*d,y+h,z-si*u-co*d];
        const actor=NightCatalog.resolve({...NightCatalog.preset('tofu'),actor:'squirrel',outfit:'red'});
        if(!actor.model||far&&!actor.far)return;
        actor.model(g,p,'Serve',actor.clothes,far);
        // 手上端著一盤 BB 彈。
        g.lathe(...p(0,-.55,.50),.17,.09,.17,[[0,.7,null,.75],[.85,.98],[1,1,'ffffff'],[1,.88],[.35,.8]],'4b83d8',far?6:14);
        if(!far)for(let k=0;k<11;k++){const a=k*2.4,r=.032*Math.sqrt(k);g.ball(...p(r*Math.cos(a),-.50,.50+r*Math.sin(a)),.020,.020,.020,k%3?cream:'e2485a',5);}
    }

    function draw(g,side,{far=false,parts={},less=false,sorted=false}={}){
        g.place(side,0);
        const {front:F,back:B}=SPEC, on=name=>parts[name]!==false, marks={};
        g.balloon={parts:marks};
        const mark=(name,fn)=>{if(!on(name))return;const a=g.opaqueCount();fn();marks[name]=[a,g.opaqueCount()];};
        mark('structure',()=>{counter(g,F,B,far);posts(g,F,B);});
        mark('board',()=>wall(g,B,far,less,sorted));
        mark('shelf',()=>{shelf(g,B,far,less);steps(g,F,far,less);});
        mark('roof',()=>roof(g,F,B,sorted));
        mark('sign',()=>sign(g,F,side,far));
        mark('guns',()=>tools(g,F,far,less));
        mark('prize',()=>{prize(g,F,far);prizeSign(g,F);});
        mark('decor',()=>decor(g,F,far));
        mark('lights',()=>lights(g,F,far));
        mark('vendor',()=>vendor(g,F,far));
    }

    // 街景圖集已滿，往下加一排 128 像素放這攤的字。舊圖塊的位置換算後不變。
    const STRIP=128, TILES={balloonShe:[0,0,100,116],balloonQi:[112,0,100,116],balloonQiu:[224,0,100,116],
        balloonPrize:[336,0,232,80],balloonPrice:[576,0,196,102],balloonWin:[780,0,236,84]};
    function lettering(materials){
        const {canvas:old,uv}=materials, w=old.width, h=old.height+STRIP;
        const canvas=document.createElement('canvas');
        canvas.width=w;canvas.height=h;
        const c=canvas.getContext('2d');
        c.drawImage(old,0,0);
        for(const key of Object.keys(uv)){const [l,t,r,b]=uv[key];uv[key]=[l,t*old.height/h,r,b*old.height/h];}
        const type=(text,x,y,size,color,line,width=0)=>{
            c.font='900 '+size+'px "Noto Serif CJK TC","Songti TC","DFKai-SB",serif';
            c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
            if(line){c.strokeStyle=line;c.lineWidth=width;c.strokeText(text,x,y);}
            c.fillStyle=color;c.fillText(text,x,y);
        };
        const plate=(w,h,fill,edge)=>{c.fillStyle=edge;c.fillRect(0,0,w,h);c.fillStyle=fill;c.beginPath();c.roundRect(5,5,w-10,h-10,8);c.fill();};
        const word=(ch,hex)=>(w,h)=>{
            c.fillStyle='#'+hex;c.fillRect(0,0,w,h);
            c.fillStyle='#ffffff55';c.beginPath();c.ellipse(w*.27,h*.22,8,14,.6,0,Math.PI*2);c.fill();
            type(ch,w/2,h/2+3,66,'#fff3d6','#3a1f32',7);
        };
        const paint={
            balloonShe:word('射',WORD_COLORS[0]),balloonQi:word('氣',WORD_COLORS[1]),balloonQiu:word('球',WORD_COLORS[2]),
            balloonPrize(w,h){
                plate(w,h,'#c23a4c','#ffcf77');
                type('★',30,h/2+1,28,'#ffcf77');type('★',w-30,h/2+1,28,'#ffcf77');
                type('最大獎',w/2,h/2+3,46,'#fff3d6','#5b1a2b',6);
            },
            balloonPrice(w,h){
                plate(w,h,'#fff0cf','#5a3f8c');
                type('10發',w*.29,h*.33,34,'#c23a4c');type('50元',w*.71,h*.33,34,'#3a1f32');
                c.fillStyle='#5a3f8c';c.fillRect(16,h*.55,w-32,2);
                type('破八顆 送小獎',w/2,h*.76,23,'#5a3f8c');
            },
            balloonWin(w,h){
                plate(w,h,'#fff0cf','#5a3f8c');
                type('全破',w*.26,h/2+3,44,'#c23a4c');type('送大獎',w*.69,h/2+3,40,'#3a1f32');
            }
        };
        for(const [name,[x,y,tw,th]] of Object.entries(TILES)){
            const l=x+4, t=old.height+y+4;
            c.save();c.translate(l,t);c.beginPath();c.rect(0,0,tw,th);c.clip();paint[name](tw,th);c.restore();
            // 邊緣往外補 4 像素，遠看縮圖時不會滲進黑邊。
            c.drawImage(canvas,l+1,t,1,th,l-4,t,4,th);c.drawImage(canvas,l+tw-2,t,1,th,l+tw,t,4,th);
            c.drawImage(canvas,l-4,t+1,tw+8,1,l-4,t-4,tw+8,4);c.drawImage(canvas,l-4,t+th-2,tw+8,1,l-4,t+th,tw+8,4);
            uv[name]=[(l+1)/w,(t+1)/h,(l+tw-1)/w,(t+th-1)/h];
        }
        materials.canvas=canvas;
        return materials;
    }
    return {SPEC,PARTS,TILES,RUBBER,POPPED,draw,plush,lettering};
})();
if(typeof module!=='undefined')module.exports=NightBalloon;
