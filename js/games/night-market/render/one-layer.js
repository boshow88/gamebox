'use strict';
// 天空和速度線直接畫進 3D 畫布，手機就不用每格把三張全螢幕畫布疊起來。
// iPhone 14 Pro 實測整機少 0.29 W（docs/night-market/engineering/heat-study.md）。?flat=0 可換回三層比較。
// 天空最後才畫，只補在還透明的地方，算式和瀏覽器疊圖相同，所以已經畫好的街景完全不變。
const NightOneLayer=(gl,sky)=>{
    const street=gl.getParameter(gl.CURRENT_PROGRAM), program=gl.createProgram();
    for(const [type,code] of [
        [gl.VERTEX_SHADER,`layout(location=0) in vec4 p;layout(location=1) in float a;out vec2 t;out float k;
            void main(){gl_Position=vec4(p.xy,1.,1.);t=p.zw;k=a;}`],
        [gl.FRAGMENT_SHADER,`precision highp float;in vec2 t;in float k;uniform sampler2D sky;uniform vec4 tint;out vec4 c;
            void main(){c=tint.a>0.?tint*k:vec4(texture(sky,t).rgb,1.);}`]]){
        const shader=gl.createShader(type);
        gl.shaderSource(shader,'#version 300 es\n'+code);
        gl.compileShader(shader);
        gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    const tint=gl.getUniformLocation(program,'tint');
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program,'sky'),4);
    // 每個頂點：畫面位置 x y、天空貼圖 u v、濃度。先是天空的 6 個頂點，再來是每條速度線，各 6 個。
    const LINES=MarketSpeedLines.rays.length, SIZE=5, QUAD=6*SIZE, data=new Float32Array(QUAD*(1+LINES)), corners=[0,1,2,2,1,3];
    const vao=gl.createVertexArray(), buffer=gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,SIZE*4,0);
    gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,1,gl.FLOAT,false,SIZE*4,16);
    gl.bindVertexArray(null);
    // 天空只在建立畫面時畫一次，之後不變，所以只上傳一次。4 號貼圖位只有這裡用。
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sky);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(street);
    const deep=sky.height/sky.width;
    // 速度線的角度、長度和濃淡都問 hud.js，這裡只多算線寬兩側的方向。
    const {rays,width}=MarketSpeedLines, reach={};
    const sides=rays.map(({c,s})=>{const long=Math.hypot(c,s);return {x:-s/long*width/2,y:c/long*width/2};});
    const xy=new Float64Array(8);
    let shown=0, raised=0;
    // 一局的狀態、設定、是否在跑、畫布高寬比
    // up：消失點往上移多少（畫面寬度的倍數），天空跟著移，下面空出來的地方在馬路後面。
    return (G,CONFIG,running,ratio,up=0)=>{
        const k=MarketSpeedLines.strength(G), lines=running && k>0;
        if(ratio!==shown || up!==raised || lines){
            // 天空貼齊底部，和 .extended 的樣式相同；畫面比較矮時裁掉上方。
            const top=1-ratio/deep, down=up/deep;
            let to=0;
            for(const i of corners){
                const right=i&1, low=i>>1;
                data[to++]=right?1:-1;data[to++]=low?-1:1;data[to++]=right;data[to++]=(low?1:top)+down;data[to++]=1;
            }
            if(lines)for(let n=0;n<LINES;n++){
                const ray=rays[n], off=sides[n], {from:r0,to:r1,alpha}=MarketSpeedLines.at(G,ray,k,reach);
                // game.js 的虛擬座標寬 600，多出來的高度全在上方。
                for(let i=0;i<4;i++){
                    const r=i>>1?r1:r0, side=i&1?1:-1;
                    xy[2*i]=(ray.c*r+off.x*side)/300;
                    xy[2*i+1]=1-2*(CONFIG.horizonY+ray.s*r+off.y*side+600*(ratio-up)-900)/(600*ratio);
                }
                for(const i of corners){
                    data[to++]=xy[2*i];data[to++]=xy[2*i+1];data[to++]=0;data[to++]=0;data[to++]=alpha;
                }
            }
            gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
            gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,to);
            shown=ratio;raised=up;
        }
        gl.useProgram(program);
        gl.bindVertexArray(vao);
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        gl.depthFunc(gl.LEQUAL);
        gl.blendFunc(gl.ONE_MINUS_DST_ALPHA,gl.ONE);
        gl.uniform4f(tint,0,0,0,0);
        gl.drawArrays(gl.TRIANGLES,0,6);
        if(lines){
            gl.disable(gl.DEPTH_TEST);
            gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
            if(G.dash>0)gl.uniform4f(tint,.85,.85*220/255,.85*130/255,.85);
            else gl.uniform4f(tint,.5,.5,.5,.5);
            gl.drawArrays(gl.TRIANGLES,6,6*LINES);
            gl.enable(gl.DEPTH_TEST);
        }
        gl.disable(gl.BLEND);
        gl.depthMask(true);
        gl.depthFunc(gl.LESS);
        gl.bindVertexArray(null);
        gl.useProgram(street);
    };
};
