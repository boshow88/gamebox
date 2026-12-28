'use strict';
// Vector masters in a 96 px square. One canvas per (item, tier), boba has one tier.
const I59Snacks=(()=>{
    const icons=new Map(),ink='#311c36',paper='#fff2cf';
    const kinds=['tea','cutlet','skewer','sausage'];
    let plate=null;
    function paint(kind,gold){
        const sheet=document.createElement('canvas');
        sheet.width=sheet.height=96;
        const c=sheet.getContext('2d');
        c.lineCap=c.lineJoin='round';
        function fill(p,color,edge,width=4){
            if(color){c.fillStyle=color;c.fill(p)}
            if(edge){c.lineWidth=width;c.strokeStyle=edge;c.stroke(p)}
        }
        const draw=(path,...args)=>fill(new Path2D(path),...args);
        function dot(x,y,r,...args){
            const p=new Path2D();p.arc(x,y,r,0,2*Math.PI);fill(p,...args);
        }
        const boba=kind==='boba';
        if(plate==='cream' && !boba && !gold){
            // Quieter than the white one: no glow. The gold ones stay as they are.
            dot(48,48,35,'#f7e6c4','#7a4a3a',3);
        }else{
            const glow=c.createRadialGradient(48,48,30,48,48,46);
            const hue=boba?'#49ffe1':gold?'#ffbf36':'#ffe7c1';
            glow.addColorStop(0,hue+(boba||gold?'da':'79'));glow.addColorStop(1,hue+'00');
            dot(48,48,46,glow);
            dot(48,48,34,boba?'#b3fff0':gold?'#ffb52d':paper,boba?'#38ebd9':gold?'#fff4a4':'#fff6e6',5);
            if(gold){
                dot(48,48,29,null,'#ac5223',3);
                draw('M19 5L22 16L33 19L22 22L19 33L16 22L5 19L16 16Z','#fffce2','#ffce46',2);
                draw('M76 62L79 70L87 73L79 76L76 84L73 76L65 73L73 70Z','#fff9b8');
            }
        }
        if(kind==='tea'){
            draw('M48 31L53 17',null,ink,4);
            draw('M35 31H61L59 70H37Z','#c66b2a',ink,5);
            draw('M38 37H58V45H38Z','#ffc568');
            draw('M41 50V62',null,'#ffd68c',3);
            draw('M32 31H64',null,ink,6);
        }else if(boba){
            draw('M52 36L65 13',null,ink,11);
            draw('M53 35L65 13',null,'#cf6359',4);
            draw('M24 34H72L66 70Q48 76 30 70Z','#ffc46d',ink,5);
            draw('M27 38H69L68 45Q48 49 28 44Z','#fff1c1');
            draw('M22 33H74',null,ink,7);
            for(const [x,y] of [[35,54],[48,51],[61,54],[41,64],[55,64]])dot(x,y,5.5,ink);
        }else if(kind==='cutlet'){
            draw('M27 52Q18 40 32 28Q39 16 56 23Q73 24 71 44L63 58Z','#ea8131',ink,5);
            draw('M32 37Q37 27 48 28',null,'#ffd688',4);
            for(const [x,y] of [[43,39],[54,34],[62,40]])dot(x,y,2.9,'#ac4929');
            draw('M23 44L47 50L72 43L64 72H32Z','#ef6252',ink,5);
            draw('M34 54L47 58L61 54',null,paper,4);
        }else if(kind==='skewer'){
            draw('M31 75L64 18',null,ink,6);
            for(const [x,y] of [[38,62],[48,45],[58,28]]){
                dot(x,y,9.4,'#d43d32',ink,3.6);
                dot(x-2,y-3,3,'#ffc881');
            }
        }else if(kind==='sausage'){
            draw('M33 75L41 59',null,ink,6);
            draw('M40 26Q44 16 57 22Q68 26 65 40Q62 60 46 68Q30 71 29 58Q28 52 35 44Z','#c53739',ink,5);
            draw('M43 30L54 39M41 42L51 49M36 53L45 59',null,'#ffbc80',4);
        }
        return sheet;
    }
    function food(kind,gold=false){
        const key=kind==='boba'?'boba':kind+(gold?'+':'');
        if(!icons.has(key))icons.set(key,paint(kind,kind!=='boba'&&gold));
        return icons.get(key);
    }
    const all=[...kinds.map(k=>[k,false]),...kinds.map(k=>[k,true]),['boba',false]];
    // Before the first food(): 'cream' or nothing.
    return {food,all,set plate(name){plate=name;icons.clear();},get count(){return icons.size}};
})();
