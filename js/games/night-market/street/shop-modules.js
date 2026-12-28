// Ground-floor modules. Each has a six-metre frontage, with +x pointing
// away from the road and +z along the street, even on the left side.
const NightShops = (() => {
    const layout = [
        ['squid','rings'], ['oyster','tofu'], ['tofu','passage'],
        ['rings','tofu'], ['oyster','squid']
    ];
    const types = {
        squid: {name:'烤魷魚', kind:'獨立攤販', front:2.59, depths:[1.5,1.7,1.9], draw:squid},
        rings: {name:'套圈圈', kind:'獨立攤販', front:2.53, depths:[2,2.3,2.6], draw:rings},
        oyster:{name:'蚵仔煎', kind:'店面延伸', front:2.66, depths:[4.4,5,5.6], draw:oyster},
        tofu:  {name:'豆花店', kind:'實體店面', front:3.68, depths:[3,4,5], draw:tofu},
        passage:{name:'住宅入口', kind:'留白', front:4.62, depths:[], draw:passage}
    };
    function blade({box},x,z,w,h,top=2.91) {
        box(x,top-h,z,w,h,.09,.45);
        box(x+.052,top-h+.05,z-.016,w-.104,h-.1,.02,.96);
        for (const dx of [.08,w-.12]) box(x+dx,top,z+.02,.036,3.2-top,.04,.53);
    }
    function table({box,ball},x,z) {
        box(x-.36,.78,z-.36,.72,.075,.72,.95);
        box(x-.062,.085,z-.062,.124,.695,.124,.54);
        for (const dz of [-.64,.64]) {
            box(x-.17,.085,z+dz-.155,.34,.39,.31,.66);
            box(x-.2,.475,z+dz-.18,.4,.055,.36,.91);
        }
        ball(x,.872,z,.095,.081,.095,.71,8,4);
    }
    // A real interior behind the counter, with a recessed entrance and side returns.
    function room(g,back,door,corner=false) {
        const {box}=g;
        box(door,.081,.05,back-door,.018,5.9,.67);
        box(back-.10,.09,.05,.10,3.29,5.9,.54);
        box(door,3.12,.05,back-door,.23,5.9,.73);
        // Set the end wall back on a corner shop, opening the sightline
        // to the counter and seating as the runner approaches it.
        const start=corner ? back-1.02 : door+.29;
        box(start,.09,.05,back-start-.01,3.1,.15,.74);
        box(door+.29,.09,5.80,back-door-.3,3.1,.15,.74);
        box(corner ? start-.03 : door,.09,.17,.32,3.11,.22,.88);
        box(door,.09,5.56,.32,3.11,.22,.88);
        for (let i=0;i<4;i++) box(back-.14,1.3,1.05+i*.89,.05,1.12,.71,i%2 ? .77 : .89);
        box(back-.31,.099,.4,.21,.86,5.15,.49,'shelf');
        box(door-.04,2.76,.1,.31,.52,5.8,.51,'facade');
        box(door-.07,2.82,.19,.034,.4,5.62,.95);
    }
    function shutter({box},back) {
        box(back,.085,0,.24,3.295,6,.52);
        for (const z of [.04,5.66]) box(4.52,.085,z,back-4.27,3.295,.30,.84);
        for (let j=0;j<14;j++) box(back-.043,.2+.208*j,.38,.05,.183,5.24,.62);
    }
    function cart(g,x,back,z,length,y) {
        const {box}=g;
        shutter(g,5.29);
        box(x-.035,.082,z-.06,back-x+.06,.02,length+.12,.43);
        box(x,.102,z,.54,y-.102,length,.72);
        box(x-.065,y,z,.69,.073,length,.97,'counter');
        for (const dz of [z+.05,z+length-.13]) {
            box(x+.08,y+.073,dz,.07,3.19-y-.073,.075,.59);
            box(back-.119,.102,dz,.093,3.30,.082,.68);
        }
        box(back-.10,.102,z,.1,3.28,length,.5);
    }
    function squid(g,x,back) {
        const {box,ball,roof}=g;
        cart(g,x,back,.42,3.9,1.04);
        roof(x-.17,.27,4.2,3.63,back-x+.17);
        box(x+.04,3.11,1.57,back-x-.06,.09,.08,.55);
        blade(g,x+.23,1.57,1.13,.55);
        // Charcoal grill, skewers, side trays, rear prep bench and exhaust hood.
        box(x+.036,1.113,1.31,.51,.11,2.06,.36);
        for (let i=0;i<7;i++) {
            const z=1.48+i*.28;
            box(x-.06,1.223,z,.61,.024,.021,.91);
            ball(x+.28,1.26,z,.19,.051,.095,.79,7,4);
        }
        for (const z of [.67,3.57]) box(x+.02,1.113,z,.42,.13,.48,.82);
        for (let j=0;j<5;j++) box(x-.015,.16,.54+j*.75,.018,.79,.69,.84);
        box(back-.45,.102,.61,.4,.85,3.45,.69,'shelf');
        box(back-.64,2.34,1.18,.54,.25,2.12,.77);
        box(back-.46,2.59,1.94,.31,.79,.52,.61);
        box(x+.50,3.135,1.55,.07,.13,1.7,.89);
    }
    function rings(g,x,back) {
        const {box,ball,point}=g;
        cart(g,x,back,.38,4.02,.68);
        // Flat, deep canopy and tiered prizes, all anchored to the same back wall.
        box(x-.14,3.17,.25,back-x+.22,.16,4.28,.78,'awning');
        box(x-.17,3.06,.22,back-x+.27,.12,4.34,.96);
        blade(g,x+.25,1.68,1.46,.43,2.99);
        for (let i=0;i<10;i++) box(x-.03,.17,.44+.39*i,.035,.44,.338,i%2 ? .93 : .61);
        box(x+.54,.41,.48,back-x-.65,.075,3.8,.69);
        for (let j=0;j<3;j++) {
            const y=.93+.565*j, ledge=back-1.10+j*.29;
            box(ledge,y-.08,.49,back-.10-ledge,.08,3.8,.91,'shelf');
            box(ledge,y-.19,.49,.04,.11,3.8,.58);
            for (let i=0;i<5;i++) {
                const z=.86+i*.76, px=ledge+.239;
                g.toys.push(point(px,y,z));
                ball(px,y+.202,z,.19,.202,.199,i%2 ? .79 : .99,8,4);
                for (const dz of [-.114,.114]) {
                    box(px-.062,y+.33,z+dz-.047,.123,.139,.095,.88);
                    box(px-.155,y+.045,z+dz-.053,.12,.112,.105,.75);
                }
            }
        }
        // A low marker on the pavement leaves the three lanes clear.
        box(2.12,.082,.56,.05,.008,3.68,.98);
        for (const z of [.64,3.97]) box(x+.04,.753,z,.29,.12,.25,.75);
    }
    function oyster(g,x,back) {
        const {box,ball,roof}=g;
        room(g,back,4.47);
        roof(x-.16,.32,4.14,3.61,4.6-x+.16);
        // Short L counter with a visible walkway into the same dining room.
        box(x,.084,.55,.62,.89,2.57,.69);
        box(x-.06,.974,.55,.75,.08,2.64,.93,'counter');
        box(x+.62,.084,.55,1.34,.97,.51,.75);
        for (const z of [.63,2.99]) box(x+.1,1.054,z,.076,2.1,.078,.59);
        for (const z of [1.62,2.53]) {
            ball(x+.29,1.085,z,.29,.06,.38,.36,14,4);
            ball(x+.29,1.14,z,.19,.035,.24,.95,10,4);
        }
        box(x+.2,2.27,1.21,.72,.23,1.76,.67);
        box(x+.43,2.5,1.84,.29,.85,.44,.78);
        box(x+.03,3.10,3.56,4.53-x,.10,.08,.60);
        blade(g,x+.28,3.56,1.45,.62);
        table(g,back-1.01,1.64);
        table(g,back-1.01,4.14);
        table(g,4.99,3.67);
    }
    function tofu(g,x,back) {
        const {box,ball}=g;
        room(g,back,x,true);
        // A recessed shop with a broad lintel, a hanging vertical sign and a
        // service window. Its open front is well behind the line of the carts.
        box(x-.66,3.16,.12,1.62,.16,5.77,.76,'awning');
        blade(g,x-.59,1.86,.61,1.19);
        for (let i=0;i<6;i++) box(x-.09,2.33,2.18+i*.544,.046,.425,.513,i%2 ? .7 : .88);
        box(x+.12,.099,.55,.76,.9,2.89,.74);
        box(x+.044,.999,.51,.91,.09,2.99,.96,'counter');
        for (let j=0;j<4;j++) {
            const z=1.02+j*.64;
            box(x+.156,1.089,z-.231,.49,.205,.462,.63);
            ball(x+.4,1.3,z,.236,.084,.217,.97,10,4);
        }
        for (const z of [.46,3.42]) box(x+.072,1.089,z,.05,.757,.05,.63);
        box(x+.06,1.846,.46,.62,.045,3.02,.9,'shelf');
        table(g,x+.59,4.56);
        table(g,back-.94,4.18);
        for (const z of [.86,1.49,2.12]) {
            box(x+.97,.099,z,.37,.47,.34,.68);
            box(x+.94,.569,z-.025,.43,.073,.39,.9);
        }
        box(back-.78,.099,.61,.62,1.1,2.44,.73);
        for (let i=0;i<3;i++) box(back-.66,1.26+i*.41,.61,.5,.055,2.44,.9,'shelf');
    }
    function passage(g,x) {
        const {box,ball}=g;
        shutter(g,5.12);
        box(x,.083,2.19,.5,2.82,1.66,.48);
        box(x-.05,.085,2.34,.05,2.54,1.33,.74);
        box(x-.48,2.89,1.87,1,.18,2.24,.87,'awning');
        for (let i=0;i<3;i++) box(x-1.2+i*.38,.082,2.04,(3-i)*.38,.15*(i+1),1.96,.78+i*.07);
        for (const z of [1.2,4.81]) {
            box(3.48,.082,z-.24,.52,.49,.48,.67);
            ball(3.73,.92,z,.33,.53,.33,.64);
        }
    }

    function makeLot(street,index,id,size=1) {
        const type=types[id], side=index%2 ? 1 : -1;
        const g=street.geometry(side,Math.floor(index/2)*6);
        g.toys=[];
        const depth=type.depths[size] ?? null;
        // Small frontage offsets vary the rhythm without moving the road or lens.
        const front=type.front+(index>=4 && id!=='passage' ? .09 : 0);
        type.draw(g,front,front+(depth ?? 0));
        return {id,index,size,depth,front,side,edges:g.edges,toys:g.toys,vertices:new Float32Array(g.vertices)};
    }
    function create(street) {
        const base=street.build(layout.length), defaults=layout.flat();
        const originals=defaults.map((id,i)=>makeLot(street,i,id));
        const lots=originals.slice();
        const rows=layout.map(pair=>pair.map(id=>types[id].name));
        function change(i,id,size=1) {
            const lot=defaults[i]===id && size===1 ? originals[i] : makeLot(street,i,id,size);
            lots[i]=lot;
            rows[Math.floor(i/2)][i%2]=types[id].name;
        }
        // Reuse unmodified meshes and batch the street only when an edit is made.
        function pack() {
            const split=base.split+lots.reduce((n,lot)=>n+lot.vertices.length/6,0);
            const vertices=new Float32Array((split-base.split)*6+base.vertices.length);
            vertices.set(base.vertices.subarray(0,base.split*6));
            let offset=base.split*6;
            for (const lot of lots) {
                vertices.set(lot.vertices,offset);
                offset+=lot.vertices.length;
            }
            vertices.set(base.vertices.subarray(base.split*6),offset);
            return {vertices,split,edges:base.edges.concat(lots.flatMap(lot=>lot.edges))};
        }
        return {lots,rows,change,pack,defaults};
    }
    return {create, layout, types, makeLot};
})();
if (typeof module !== 'undefined') module.exports=NightShops;
