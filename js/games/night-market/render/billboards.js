'use strict';
// The street program leaves its material atlas on unit 0. Keep the sprites on unit 1.
function NightBillboards(gl,art,food,kinds,paintArrow,paintGap){
    const street=gl.getParameter(gl.CURRENT_PROGRAM);
    const program=gl.createProgram();
    function shader(type,source){
        const s=gl.createShader(type);
        gl.shaderSource(s,'#version 300 es\n'+source);
        gl.compileShader(s);
        if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
        gl.attachShader(program,s);
        gl.deleteShader(s);
    }
    shader(gl.VERTEX_SHADER,`
        layout(location=0) in vec3 point;
        layout(location=1) in vec3 tex;
        uniform float halfH;
        out vec3 uvAlpha;
        void main(){
            float z=point.z;
            vec2 ndc=vec2(point.x/512.-1.,1.-point.y/halfH);
            gl_Position=vec4(ndc*z,(66.1*z-13.2)/65.9,z);
            uvAlpha=tex;
        }`);
    shader(gl.FRAGMENT_SHADER,`
        precision highp float;
        uniform sampler2D atlas;
        in vec3 uvAlpha;
        out vec4 color;
        void main(){color=texture(atlas,uvAlpha.xy)*uvAlpha.z;}`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    const halfH=gl.getUniformLocation(program,'halfH');
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program,'atlas'),1);
    gl.useProgram(street);

    // Each edge gets a transparent texel even at the smallest enabled mip level.
    function bake(){
        const size=2048,pad=16;
        const sheet=document.createElement('canvas');
        sheet.width=sheet.height=size;
        const c=sheet.getContext('2d');
        let x=pad,y=pad,row=0;
        function tile(w,h,paint){
            if(x+w+pad>size){x=pad;y+=row+2*pad;row=0;}
            if(y+h+pad>size)throw Error('角色貼圖集空間不足');
            c.save();
            c.translate(x,y);
            paint(c);
            c.restore();
            const rect={u:x/size,v:y/size,right:(x+w)/size,bottom:(y+h)/size};
            row=Math.max(row,h);
            x+=w+2*pad;
            return rect;
        }
        const copy=img=>tile(img.width,img.height,c=>c.drawImage(img,0,0));
        const cats={hello:copy(art.cat('hello'))};
        const aura=NightAura.tiles(tile);
        for(let i=0;i<12;i++)cats[i]=copy(art.cat(i));
        cats.air=copy(art.cat('air'));
        cats.slide=copy(art.cat('slide'));
        const chef=copy(art.obstacle('chef'));
        const shadow=(w,h,color)=>tile(w,h,c=>{
            c.fillStyle=color;c.beginPath();c.ellipse(w/2,h/2,w/2,h/2,0,0,2*Math.PI);c.fill();
        });
        const idleShadow=shadow(478,72,'#140e2f66'),runShadow=shadow(444,116,'#1e112960');
        const gap=tile(256,256,c=>{c.translate(128,160);c.scale(256,256);paintGap(c);});
        // At distance the old stroke has a one-virtual-pixel minimum. Sample
        // widths .030 through .075 m (the extreme is 66/900 m per pixel).
        const arrows=[];
        for(let i=0;i<=9;i++)arrows.push(tile(128,128,c=>paintArrow(c,64,64,128,1,(.03+i*.005)*128)));
        const snacks=[{},{}];
        for(const kind of kinds)for(let g=0;g<2;g++)snacks[g][kind]=copy(food.food(kind,!!g));
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sheet);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
        sheet.width=sheet.height=1;
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,4);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.activeTexture(gl.TEXTURE0);
        return {cats,chef,aura,idleShadow,runShadow,snacks,gap,arrows};
    }
    const tiles=bake();
    const vao=gl.createVertexArray(),buffer=gl.createBuffer();
    const data=new Float32Array(240*6*6);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
    for(let i=0;i<2;i++){
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);
    }
    let used=0,top=0,after=0;
    function vertex(x,y,z,u,v,a){
        data[used++]=x;data[used++]=y;data[used++]=z;
        data[used++]=u;data[used++]=v;data[used++]=a;
    }
    // Rotate the destination rectangle about the original canvas anchor (x,y).
    function quad(tile,z,x,y,left,up,w,h,angle=0,alpha=1){
        const c=Math.cos(angle),s=Math.sin(angle);
        const ax=x+c*left-s*up,ay=y+s*left+c*up;
        const bx=ax+c*w,by=ay+s*w;
        const dx=-s*h,dy=c*h;
        const {u,v,right,bottom}=tile;
        vertex(ax,ay,z,u,v,alpha);
        vertex(bx,by,z,right,v,alpha);
        vertex(ax+dx,ay+dy,z,u,bottom,alpha);
        vertex(ax+dx,ay+dy,z,u,bottom,alpha);
        vertex(bx,by,z,right,v,alpha);
        vertex(bx+dx,by+dy,z,right,bottom,alpha);
    }
    // One upload, with separate draw ranges for the scene, runner and chaser.
    // Leave room for shadow, cat, owner and what the cat wears (aura.js) on dense custom routes.
    function sceneFull(){return used>=data.length-116*36;}
    function beginRunner(){top=used/6;}
    function endRunner(){after=used/6;}
    function flush(ratio,drawModel,drawOwner){
        if(!used)return;
        const count=used/6;
        gl.useProgram(program);
        gl.uniform1f(halfH,512*ratio);
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,used);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.depthFunc(gl.LEQUAL);
        if(top)gl.drawArrays(gl.TRIANGLES,0,top);
        if(after>top){
            gl.disable(gl.DEPTH_TEST);
            gl.drawArrays(gl.TRIANGLES,top,after-top);
            gl.enable(gl.DEPTH_TEST);
        }
        if(drawModel){
            drawModel();
            gl.bindVertexArray(vao);
            gl.useProgram(program);
        }
        if(count>after)gl.drawArrays(gl.TRIANGLES,after,count-after);
        drawOwner?.();         // nearest of all, in front of what the cat wears
        gl.depthFunc(gl.LESS);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        gl.useProgram(street);
        used=top=after=0;
    }
    return {tiles,quad,sceneFull,beginRunner,endRunner,flush};
}
