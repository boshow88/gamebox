// Hand-drawn surface patterns. Only flat materials and lettering go in the
// atlas. The projection, lighting, product silhouettes and overlap are 3D.
const NightMaterials = (() => {
    const ink='#3a1f32', gold='#ffcf77', paper='#fff0bb';
    function gradient(c,h,...colors) {
        const g=c.createLinearGradient(0,0,0,h);
        colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
        return g;
    }
    function light(c,x,y,r,core,outer) {
        const g=c.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,core);
        g.addColorStop(1,outer);
        c.fillStyle=g;
        c.fillRect(x-r,y-r,r*2,r*2);
    }
    function ellipse(c,x,y,w,h,color) {
        c.fillStyle=color;
        c.beginPath(); c.ellipse(x,y,w,h,0,0,Math.PI*2); c.fill();
    }
    function sky(canvas,style) {
        canvas.width=768;
        const extra=style?768:0;
        canvas.height=1152+extra;
        const c=canvas.getContext('2d');
        if(extra){
            c.translate(0,extra);
            const dusk=style==='plum', old=style==='legacy';
            // 原圖頂端是 #27215a。往上同一條漸層逐漸變暗，最上方是按鈕列的純色。
            const g=c.createLinearGradient(0,-extra,0,0);
            g.addColorStop(0,dusk?'#1b1029':'#0f1030');
            g.addColorStop(.3,dusk?'#1b1029':'#0f1030');
            g.addColorStop(1,'#27215a');
            c.fillStyle=old?'#27215a':g;
            c.fillRect(0,-extra,768,extra);
            // 星點沿用原圖的樣式與密度（約每 2.5 像素高一顆），從接縫往上逐漸變疏、變暗，
            // 頂端 30% 不放星星。固定亂數，每次開局一樣。
            let seed=20261222;
            const rand=()=>(seed=(seed*1664525+1013904223)>>>0)/4294967296;
            const clear=extra*.7;
            for(let y=0;!old&&y>-clear;y-=2.46){
                const f=1+y/clear;                    // 1 在接縫，0 在純色區
                const keep=f*f*(3-2*f);
                if(rand()>keep)continue;
                const x=rand()*762;
                c.globalAlpha=.25+.75*keep;
                const r=.55+.55*keep;
                ellipse(c,x,y+rand()*2.46,r,r,dusk?'#ffe7c4':'#fff9d7');
                if(rand()<keep/6){c.fillRect(x-.5,y-4*keep,1,8*keep);c.fillRect(x-3*keep,y-.5,6*keep,1);}
            }
            c.globalAlpha=1;
        }
        c.fillStyle=gradient(c,365,'#27215a','#62438a','#ca7090','#ffab77');
        c.fillRect(0,0,768,1152);
        for (let i=0;i<74;i++) {
            const x=(i*277)%762,y=(i*i*23+51)%182;
            ellipse(c,x,y,1.1,1.1,'#fff9d7');
            if (i%6===0) {
                c.fillRect(x-.5,y-4,1,8);
                c.fillRect(x-3,y-.5,6,1);
            }
        }
        light(c,453,107,100,'#fff6a587','#ffad8500');
        ellipse(c,453,107,43,43,'#ffe4a5');
        for (const [x,y] of [[477,132],[217,116],[338,172]]) {
            for (let i=0;i<4;i++) ellipse(c,x+23*i,y,39-3*i,[5,14,9,4][i],'#af638c');
        }
        for (let j=0;j<2;j++) for (let i=0;i<27;i++) {
            const h=196+(i*67%57)+j*51;
            c.fillStyle=j?'#643e68':'#825179';
            c.fillRect(32*i,h,34,200);
            c.fillStyle='#ffbd7b';
            for(let n=0;n<i%4;n++) c.fillRect(32*i+7,h+9+n*14,6,5);
        }
        c.fillStyle='#363665';
        c.fillRect(315,76,4,109);
        c.fillRect(307,91,20,200);
        for (let i=0;i<8;i++) {
            const y=107+i*16;
            c.beginPath(); c.moveTo(298,y);c.lineTo(336,y);
            c.lineTo(332,y+15);c.lineTo(302,y+15);c.fill();
            c.fillStyle='#7af1ef';
            c.fillRect(300,y+2,15,2);c.fillRect(320,y+2,14,2);
            c.fillStyle='#363665';
        }
        const haze=c.createLinearGradient(0,205,0,342);
        haze.addColorStop(0,'#bb577200');haze.addColorStop(1,'#f59270');
        c.fillStyle=haze;c.fillRect(0,205,768,947);
    }
    // Each portrait wraps around the front half of the head. Center the eyes
    // near the widest part so the expression survives a three-quarter view.
    function portrait(c,rabbit) {
        const brown='#482438', vanilla='#fff1cf';
        const path=(points,fill,stroke,width)=>{
            const shape=new Path2D(points);
            if(fill){ c.fillStyle=fill;c.fill(shape); }
            if(stroke){ c.strokeStyle=stroke;c.lineWidth=width;c.stroke(shape); }
        };
        c.lineCap=c.lineJoin='round';
        c.fillStyle=rabbit?gradient(c,300,'#f4c791','#fff4d8','#ffebd3','#d69178')
            :gradient(c,300,'#99412d','#ef863f','#eb7831','#b64a2a');
        c.fillRect(0,0,384,300);
        if(!rabbit){
            path('M0 180 Q30 189 72 187 C129 186 134 142 174 155 Q192 162 210 155 C250 142 255 186 312 187 Q354 189 384 180 L384 300 H0Z',
                gradient(c,300,'#ffdb91',vanilla,'#f6cb99'));
            path('M0 53 Q170 111 384 42 V109 Q215 139 0 118Z','#98383555');
            path('M0 46 Q164 91 384 36 V94 Q196 130 0 99Z','#ffebc8');
            path('M0 80 Q124 112 384 77',null,'#d27552',5);
            path('M0 52 Q157 96 384 41',null,'#fffbdc',6);
        }
        for(const sign of [-1,1]){
            c.save(); c.translate(192,0);c.scale(sign,1);
            ellipse(c,88,182,25,11,rabbit?'#fa947e':'#ee8660');
            for(let i=0;i<3;i++)path('M'+(74+i*10)+' 185 l5 -7',null,'#dc585550',3);
            if(rabbit) {
                path('M32 151 C35 132 58 128 66 145',null,brown,10);
                path('M61 140 Q68 143 74 135',null,brown,5);
                path('M40 116 Q48 109 57 115',null,'#bd7052',5);
            } else {
                ellipse(c,51,126,14,7,vanilla);
                ellipse(c,49,153,12,16,brown);
                ellipse(c,46,146,4,4,'#fff7dc');
                path('M40 161 Q48 167 55 160',null,'#964534',3);
            }
            c.restore();
        }
        if(rabbit) {
            path('M170 175 Q191 187 214 175 Q193 222 170 175Z','#a23645',brown,4);
            ellipse(c,192,163,9,6,'#b55351');
        }else{
            path('M175 167 Q192 154 209 167 Q208 181 192 184 Q176 182 175 167Z',brown);
            ellipse(c,187,167,6,2.6,'#ac7971');
            path('M171 191 Q192 200 214 191 Q194 240 171 191Z','#d85c53',brown,4);
            path('M156 185 Q170 204 192 182 Q213 204 228 184',null,brown,6);
        }
    }
    function atlas(road=false,longStreet=false) {
        const canvas=document.createElement('canvas'), size=1024, uv={};
        canvas.width=canvas.height=size;
        const c=canvas.getContext('2d');
        let x=0,y=0,row=0;
        function tile(name,w,h,draw) {
            if(x+w+8>size){x=0;y+=row;row=0;}
            if(y+h+8>size) throw Error('Material atlas full');
            c.save();
            c.translate(x+4,y+4);
            c.beginPath();c.rect(0,0,w,h);c.clip();
            draw(w,h);
            c.restore();
            uv[name]=[(x+5)/size,(y+5)/size,(x+w+3)/size,(y+h+3)/size];
            x+=w+8;
            row=Math.max(row,h+8);
        }
        function rect(x,y,w,h,r,color,stroke,width=3) {
            c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();
            if (stroke) {c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
        }
        function type(text,x,y,size,color,angle=0) {
            c.save(); c.translate(x,y);c.rotate(angle);
            c.font='900 '+size+'px "Noto Serif CJK TC","Songti TC","DFKai-SB",serif';
            c.textBaseline='middle';c.textAlign='center';
            c.lineJoin='round';c.lineWidth=size*.027;
            c.fillStyle=c.strokeStyle=color;c.strokeText(text,0,2);c.fillText(text,0,2);c.restore();
        }
        function sign(name,text,width,height,top,bottom,vert=false) {
            tile(name,width,height,(w,h)=>{
                rect(0,0,w,h,10,ink);
                rect(6,6,w-12,h-12,12,gradient(c,h,top,bottom),gold,5);
                for (const i of [16,w-16]) for (const j of [16,h-16]) ellipse(c,i,j,3,3,gold);
                const step=(vert?h-20:w-20)/text.length;
                [...text].forEach((a,i)=>{
                    const x=vert?w/2:10+step*(i+.5),y=vert?10+step*(i+.5):h/2;
                    type(a,x+2,y+4,step*.83,ink);
                    type(a,x,y,step*.83,paper,i%2 ? .045:-.035);
                });
            });
        }
        sign('bean','豆花',108,214,'#176663','#0a494b',true);
        sign('squid','烤魷魚',348,136,'#473a6c','#282442');
        sign('gate','夜市',184,96,'#a43132','#661f3b');
        tile('menu',126,212,(w,h)=>{
            rect(0,0,w,h,4,'#ffd88b',ink,7);
            for (const [i,t] of ['手工豆花','花生','粉圓','紅豆','綠豆'].entries()){
                type(t,w/2,25+39*i,22,i?'#70332d':'#be3524');
                rect(13,43+i*39,w-26,2,0,'#b86442');
            }
        });
        tile('halo',128,128,()=>light(c,64,64,64,'#ffbd49a5','#ff9c2800'));
        // G1 shares this gap with the chicken breading tile above it.
        if(longStreet){
            y=92;
            sign('teaShop','手搖茶',78,122,'#206c61','#195150',true);
            y=0;
        }
        // Stained wood, enamel, rolled metal and glazed wall tiles.
        tile('wood',232,176,(w,h)=>{
            for(let i=0;i<8;i++){
                const a=i*29;
                rect(a,0,29,h,0,gradient(c,h,'#9b4935',['#db8150','#f0955e','#cb6743'][i%3],'#954336'),ink,2);
                rect(a+2,0,2,h,0,'#ffbd77');
                c.lineWidth=1.6;c.strokeStyle='#913e3099';
                for(let j=0;j<3;j++){
                    const b=a+7+j*7;
                    c.beginPath();c.moveTo(b,6);c.bezierCurveTo(b+7,80,b-9,83,b,172);c.stroke();
                }
                ellipse(c,a+13,16,2,2,ink);
            }
        });
        tile('ceramic',232,176,(w,h)=>{
            for(let i=0;i<8;i++) for(let j=0;j<6;j++){
                const a=i*29,b=j*h/6;
                rect(a,b,30,30,1,['#edaf91','#fabd97','#ffc79d','#efb499'][(i*i+j*3+i*j)%4],'#99555a',1.5);
                rect(a+2,b+2,25,1.5,0,'#ffdfac');
            }
        });
        tile('grille',228,176,(w,h)=>{
            rect(0,0,w,h,0,gradient(c,h,'#432745','#ff9a4a','#ffdb79'));
            for(let i=0;i<4;i++){
                const a=i*57;
                rect(a,1,57,174,1,'#0000',ink,6);
                rect(a+15,8,26,159,2,'#0000','#6b3b32',4);
                rect(a+21,54,15,69,1,'#0000','#532b37',4);
            }
            for(const b of [0,41,133,171])rect(0,b,w,5,0,ink);
            rect(4,6,2,165,0,paper);
        });
        tile('shutter',216,176,(w,h)=>{
            rect(0,0,w,h,0,gradient(c,h,'#71445a','#ae7063','#754651'));
            for(let j=0;j<14;j++){
                rect(0,j*13,w,2,0,'#482941');
                rect(0,j*13+3,w,1,0,'#d7987b');
            }
        });
        if(longStreet) sign('fruitShop','水果',72,166,'#b63b42','#81394a',true);
        tile('fan',155,155,()=>{
            rect(0,0,155,155,8,'#dfad97',ink,4);
            ellipse(c,77,77,62,62,ink);
            c.save();c.translate(77,77);
            for(let i=0;i<6;i++){c.rotate(Math.PI/3);ellipse(c,30,2,25,11,'#ae7f7d');}
            c.restore();
            for(let j=0;j<5;j++)rect(23,38+j*19,108,3,0,'#d4a78b');
            ellipse(c,77,77,11,11,'#734955');
        });
        tile('charcoal',174,135,(w,h)=>{
            rect(0,0,w,h,0,'#4b1d31');
            for(let i=0;i<60;i++)ellipse(c,13+i*71%153,11+i*41%116,10,8,i%3?'#e74118':'#ffb428');
            for(let i=0;i<14;i++)rect(i*13,0,6,h,0,'#502033',ink,1);
        });
        tile('lamp',126,160,(w,h)=>{
            rect(0,0,w,h,0,gradient(c,h,'#ce291e','#ffaf2d','#ffe576','#ff9b1c','#ec3a1b'));
            for(let j=1;j<9;j++)rect(0,j*18,w,1.7,0,'#b42d15');
        });
        tile('tiles',224,158,(w,h)=>{
            rect(0,0,w,h,0,'#cf9694');
            for(let j=0;j<5;j++) for(let i=-1;i<6;i++)
                rect((i+.5*(j%2))*w/6,j*h/5,w/6,h/5,0,(i+j)%3?'#eda590':'#e39b87','#a2616a',1.6);
        });
        sign('coal','炭烤',161,88,'#b64126','#8b2732');
        tile('flavors',136,179,(w,h)=>{
            rect(0,0,w,h,4,'#ffdd96',ink,7);
            for (const [i,t] of ['炭火現烤','原味','小辣','蒜香'].entries()) {
                type(t,w/2,26+42*i,i?29:24,i?'#74333a':'#bb3116');
                rect(12,45+42*i,112,1.5,0,'#b86442');
            }
        });
        sign('pudding','手工豆花',256,81,'#277664','#125457');
        sign('snack','小吃',117,65,'#d67228','#be3827');
        sign('games','套圈圈',162,65,'#cc6933','#9a2134');
        tile('kernels',216,100,(w,h)=>{
            rect(0,0,w,h,0,'#a4431d');
            for(let i=0;i<13;i++) for(let j=0;j<10;j++){
                const px=i*w/13,py=j*h/10;
                const charred=(3*i+j*j+7*i*j)%17<3;
                rect(px,py,16,10,3,charred?'#c26015':i%3?'#ffc338':'#ff9620');
                rect(px+2,py+1,10,3,2,charred?'#84311a':'#ffdf75');
            }
        });
        if(road) sign('line','排隊',194,96,'#db4334','#8c2337');
        x=0; y+=row; row=0; // Both faces share the final atlas row.
        tile('cook',384,300,()=>portrait(c,false));
        tile('host',384,300,()=>portrait(c,true));
        sign('corn','烤玉米',224,88,'#a63620','#5b2718');
        return {canvas,uv};
    }
    return {sky,atlas,portrait};
})();
