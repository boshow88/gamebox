// Metres, Y up, +Z down the street. Shared by the renderer and the geometry checks.
const NightStreet = (() => {
    const camera = { focal: 900, horizon: 392, eye: 3.35, follow: .32 };
    const lane = 1.3, period = 36, curb = 1.95;
    function visibleCopies(travel, span=period) {
        const copies = [];
        const start = -(((travel-.5)%span+span)%span)-.5;
        for (let z=start; z<48.5; z+=span) copies.push(z);
        return copies;
    }
    const rows = [
        ['雞排', '豆花'], ['烤魷魚', '套圈圈'], ['地瓜球', '手搖飲'],
        ['豆花', '雞排'], ['套圈圈', '烤魷魚'], ['手搖飲', '地瓜球']
    ];
    function project([x,y,z], c, travel = 0, player = 0) {
        const scale = c.focal / (z - travel);
        return [512 + (x - player * c.follow) * scale, c.horizon + (c.eye - y) * scale];
    }

    // Bake flat lighting into a single triangle buffer. Keep the long edges
    // of the actual geometry for inspection, including mirrored left booths.
    function geometry(side=1, origin=0) {
        const vertices = [], edges = [], stalls = [];
        function place(direction, z) { side=direction; origin=z; }
        function point(x,y,z) { return [side*x, y, z+origin]; }
        function face(a,b,c,d,tone) {
            const r = tone*1.07-.05, g = tone*1.01, blue = tone*.91+.088;
            for (const p of d ? [a,b,c,a,c,d] : [a,b,c]) vertices.push(...p,r,g,blue);
        }
        function box(x,y,z,w,h,l,tone=.85,tag) {
            const a = point(x,y,z), b = point(x+w,y,z), c = point(x+w,y+h,z), d = point(x,y+h,z);
            const e = point(x,y,z+l), f = point(x+w,y,z+l), g = point(x+w,y+h,z+l), k = point(x,y+h,z+l);
            face(a,b,c,d,tone*.93);
            face(a,d,k,e,tone*(side===1 ? .8 : .71));
            face(b,c,g,f,tone*.78);
            face(e,f,g,k,tone*.72);
            face(d,c,g,k,tone*1.04);
            face(a,b,f,e,tone*.55);
            if (tag) edges.push({tag, a:d, b:k});
        }
        function ball(x,y,z,rx,ry,rz,tone,segments=8,rings=5) {
            function vertex(i,j) {
                const a = 2*Math.PI*i/segments, b = Math.PI*(j/rings-.5);
                return point(x+rx*Math.cos(a)*Math.cos(b),y+ry*Math.sin(b),z+rz*Math.sin(a)*Math.cos(b));
            }
            for (let j=0; j<rings; j++) for (let i=0; i<segments; i++) {
                const brightness = .8+.18*Math.sin(Math.PI*((j+.5)/rings-.5))-.07*side*Math.cos((i+.5)*2*Math.PI/segments);
                face(vertex(i,j),vertex(i+1,j),vertex(i+1,j+1),vertex(i,j+1),tone*brightness);
            }
        }
        function roof(x,z,length,top,depth=1.86) {
            const eave = top-.46;
            for (let i=0; i<8; i++) {
                const z0 = z+i*length/8, z1 = z+(i+1)*length/8, tone = i%2 ? .97 : .79;
                const a=point(x,eave,z0), b=point(x+depth,top,z0);
                const c=point(x+depth,top,z1), d=point(x,eave,z1);
                face(a,b,c,d,tone);
                face(a,point(x,eave-.12,z0),point(x,eave-.12,z1),d,tone*.68);
                face(point(x,eave-.12,z0),point(x,eave-.12,z1),point(x,eave-.21,(z0+z1)/2),null,tone*.68);
                if (!i) face(a,b,point(x+depth,eave,z0),null,.83);
            }
            box(x,eave-.03,z,.09,.03,length,.8,'awning');
        }
        function booth(name,x,length,height) {
            const toys = name==='套圈圈', sign = name==='豆花' || name==='手搖飲';
            // Local coordinates for the entire stall. No view-dependent offsets.
            const counter = toys ? .77 : 1.09;
            const s = {name, side, start:origin, end:origin+length, x, toys:[]};
            stalls.push(s);
            box(x-.06,.081,-.05,1.86,.009,length+.1,.44);
            box(x+1.5,.09,0,.09,height-.14,length,.62);
            box(x,.09,0,.58,counter-.09,length,.82);
            for (let i=0; i<7; i++) box(x-.017,.15,i*length/7+.02,.018,counter-.23,length/7-.04,.9);
            box(x-.07,counter,0,.75,.085,length,.98,'counter');
            for (const z of [.04,length-.11]) {
                box(x+.1,counter+.085,z,.075,height-counter-.6,.07,.68);
                box(x+1.41,.1,z,.1,height-.17,.08,.76);
            }
            if (toys) {
                for (let j=0; j<3; j++) {
                    const y = 1.02+.55*j;
                    box(x+.89,y,.04,.61,.065,length-.08,.94,'shelf');
                    for (let k=0; k<5; k++) {
                        const z=(k+.5)*length/5;
                        const anchor = point(x+1.16,y+.065,z);
                        s.toys.push({anchor, shelfY:y+.065});
                        ball(x+1.16,y+.265,z,.17,.2,.18,k%2?.92:.73,6,4);
                        for (const offset of [-.1,.1]) box(x+1.12,y+.39,z+offset-.042,.09,.14,.084,.93);
                    }
                }
            } else {
                for (const y of [1.4,2.06]) box(x+1.11,y,.12,.4,.07,length-.24,.76,'shelf');
                for (let k=0;k<4;k++) {
                    const z = .47+k*(length-.92)/3;
                    if (sign) {
                        box(x+.07,counter+.085,z-.2,.42,.23,.4,.7);
                        ball(x+.28,counter+.315,z,.21,.085,.2,.98,8,4);
                    } else {
                        box(x+.06,counter+.085,z-.25,.43,.055,.5,.63);
                        for (const offset of [-.1,.1]) ball(x+.3,counter+.17,z+offset,.17,.085,.08,.93,6,4);
                    }
                }
            }
            roof(x-.19,-.1,length+.2,height);
            // Projecting signboard, intentionally perpendicular to the storefront.
            const w=sign ? .56 : 1.31, h=sign ? 1.03 : .54;
            const hanger=sign ? 1.15 : 1.5;
            const boardX = x+.21;
            box(x+.05,height-.53,hanger,1.5,.07,.07,.55);
            for (const dx of [.04,w-.08]) box(boardX+dx,height-.79,hanger,.04,.27,.04,.56);
            box(boardX,height-.75-h,hanger,w,h,.09,.49);
            box(boardX+.045,height-.705-h,hanger-.016,w-.09,h-.09,.017,.96);
        }
        function building(i, open) {
            const x = 4.42 + .12*(i%3), height=7.5+1.1*(i%4);
            if (open) {
                box(x+.4,3.54,0,4.3,height-3.46,6,.72);
                box(x+.03,3.38,0,4.68,.16,6,.67);
            } else {
                box(x+.4,.08,0,3.4,height,6,.72);
                box(x+.35,.09,.32,.06,3.09,5.36,.45);
                for (const z of [.04,5.63]) box(x,.08,z,.48,3.52,.31,.86);
            }
            for (let y=3.54;y<height-1;y+=3) {
                box(x+.02,y,0,.41,.21,6,.94,'facade');
                for (const z of [.5,3.25]) {
                    box(x+.29,y+.67,z,.115,1.62,2.19,.48);
                    box(x+.18,y+.57,z-.12,.22,.12,2.43,.91);
                    for (const dz of [0,1.07,2.13]) box(x+.26,y+.69,z+dz,.08,1.6,.06,.86);
                }
                if ((i+y)%3<1) {
                    box(x-.22,y+.23,.3,.68,.12,5.4,.92);
                    box(x-.22,y+1,.3,.07,.065,5.4,.88,'balcony');
                    for (let j=0;j<13;j++) box(x-.22,y+.35,.32+j*.44,.045,.65,.045,.73);
                }
            }
            box(x-.04,height,0,.54,.22,6,.93,'roofline');
        }

        return {vertices, edges, stalls, place, point, face, ball, box, roof, booth, building};
    }

    // A supplied row count reserves the ground floor for removable shop modules.
    function build(openRows) {
        const {vertices, edges, stalls, place, point, face, ball, box, booth, building} = geometry();
        const count=openRows ?? rows.length;
        const period=count*6;
        box(-curb,-.15,0,curb*2,.15,period,.49);
        // The entrance is part of the repeating street, never a fixed backdrop.
        for (const x of [-2.52,2.24]) {
            box(x,.08,16.75,.28,5.58,.28,.65);
            box(x-.09,.08,16.66,.46,.54,.46,.76);
        }
        box(-2.92,4.46,16.69,5.84,.22,.4,.72);
        box(-2.76,5.27,16.69,5.52,.36,.4,.73);
        box(-3.06,5.63,16.47,6.12,.17,.84,.62);
        box(-2.71,5.8,16.64,5.42,.25,.5,.8);
        box(-.85,4.71,16.79,1.7,.53,.1,.94);
        for (const z of [3.98,22.84]) {
            // A sagging line of lanterns gives an overhead depth cue.
            for (let j=-6;j<6;j++) {
                const a=j*.8, b=a+.8;
                const y=4.45+.04*a*a, next=4.45+.04*b*b;
                face(point(a,y,z),point(b,next,z),point(b,next+.024,z),point(a,y+.024,z),.44);
                if (j%2) {
                    box(a-.014,y-.28,z-.014,.028,.29,.028,.52);
                    ball(a,y-.33,z,.155,.211,.155,.96);
                    box(a-.06,y-.58,z-.06,.12,.07,.12,.55);
                }
            }
        }
        for (const side of [-1,1]) {
            place(side,0);
            box(curb,0,0,3,.08,period,.76,'curb');
            box(curb-.11,0,0,.065,.004,period,.96,'stripe');
            for (let j=0;j<period;j+=2) {
                box(lane/2,.001,j,.024,.003,.89,.75);
                box(curb-.23,0,j,.085,.005,.96,.89);
                for (let k=0;k<4;k++) box(curb,.08,j+k*.5,2.8,.001,.013,.55);
            }
            for (let i=0; i<count; i++) {
                const variant=(i+(side===1?2:0))%6;
                place(side,i*6);
                building(variant,openRows);
                if (openRows) continue;
                place(side,i*6+[0,.27,-.18,.54,.06,-.24][variant]);
                booth(rows[i][side===1?1:0], [2.56,2.71,2.6,2.49,2.78,2.63][variant],
                    [3.54,4.12,3.72,3.13,3.88,4.32][variant],3.62+(variant%3)*.09);
            }
        }
        const split = vertices.length/6;
        place(1,0);
        // A scale mannequin, drawn with a separate translation, same projection.
        ball(0,.016,0,.43,.012,.32,.39,16,4);
        for (const d of [-1,1]) {
            box(d*.145-.074,.025,-.09,.148,.31,.2,.76);
            ball(d*.27,.56,0,.084,.2,.095,.94);
            const a=point(d*.375,1.19,-.16), b=point(d*.375,1.19,.16);
            const c=point(d*.09,1.23,0), t=point(d*.38,1.51,0);
            face(a,b,t,null,.73); face(a,c,t,null,.92); face(b,c,t,null,.78);
        }
        ball(0,.54,0,.266,.345,.206,.8);
        ball(0,.836,0,.287,.086,.246,.56);
        ball(0,1.107,0,.416,.305,.307,.98,16,10);
        box(-.178,.345,-.277,.356,.38,.17,.59);
        box(-.17,.525,-.29,.34,.185,.034,.76);
        for (let j=0;j<10;j++) ball(.145+.31*Math.sin(j*.215),.31-.163*Math.sin(j*.45),-.145,.068,.077,.068,j%3?.94:.75,7,4);
        return {vertices:new Float32Array(vertices), split, edges, stalls};
    }
    return {build, geometry, camera, rows, period, lane, curb, project, visibleCopies};
})();
if (typeof module !== 'undefined') module.exports = NightStreet;
