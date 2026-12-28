// Load only on the explicit review URL. These classic scripts also power the separate studies.
export async function loadArtReview(){
    const lively=window.NightMarketCourse.options.lively;
    const assets=['boar','queue','stalls','snacks','ramps','sign','pinball','cart','guests','chairs'].map(id=>id+'/model');
    assets.push('cart/motion');
    const {fresh,festive,lean,quiet:less,courier}=NightLook;
    if(fresh)assets.push('balloon/plush','balloon/model','vendor-bear','guest-pair');
    if(lively)assets.push('stalls/parking');
    if(['E2','E3','live'].includes(window.NightMarketCourse.lab?.mode))assets.push('relay/model');
    // The otter courier is one of three riders ('mixed'), or in every place of the bear's ('always').
    if(courier)assets.push('otter/model');
    const patterns=window.NightMarketCourse.style.name==='patterns';   // fun=patterns: the cones
    if(patterns)assets.push('bar/model');
    const load=(id,folder)=>NightLoading.retry(()=>new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.src=new URL((folder??'../assets/models/')+id+'.js?v=arch7',import.meta.url);
        script.onload=resolve;
        script.onerror=()=>reject(Error('無法載入 '+id));
        document.head.append(script);
    }));
    await Promise.all(assets.map(id=>load(id)));
    // These read the models above as they load.
    if(fresh)await Promise.all(['vendor','guest','oyster'].map(id=>load(id,'../street/')));
    const sign=festive?g=>I59Curtain(g):I59Sign;
    const segments=new WeakMap();
    function prop(id,o,obstacles,distance){
        if(id==='sign')return o.variant%3===0?'roundSign':id;
        if(id!=='queue' && id!=='cart')return id;
        if(o.parking)return 'parking'+o.parking;
        let segment=segments.get(o);
        if(!segment){
            // A row is generated in full before entering the camera. Never join across an exit.
            const next=obstacles.some(n=>n.row && n.kind===o.kind && n.lane===o.lane &&
                (id==='cart'?n.z-o.z>=1.599 && n.z-o.z<=2.001:Math.abs(n.z-o.z-2.8)<.001));
            if(id==='cart'){
                const middle=Math.round(o.z/4)%2?'fruit':'tea';
                const single=o.variant%3===0?'soup':'cart';
                const name=o.row?(next?'awning'+middle:'awningend'):(next?'awninghead':single);
                segment={near:name,far:name};
            }else{
                const middle=Math.round(o.z/2.8)%2?'middleA':'middleB';
                const part=o.row?(next?middle:'tail'):(next?'head':'single');
                segment={near:part==='single'?'queue':part,far:part+'Far'};
            }
            segments.set(o,segment);
        }
        return distance>=18?segment.far:segment.near;
    }
    function register(renderer){
        for(const role of I59Queue.roles){
            if(role!=='single')renderer.mesh(role,g=>I59Queue.build(g,role,false,lively,festive),StreetLayer.queue);
            renderer.mesh(role+'Far',g=>I59Queue.build(g,role,true,lively,festive),StreetLayer.queue);
        }
        if(lively)for(const role of ['head','red','blue','cream','end'])
            renderer.mesh('parking'+role,g=>MarketParking(g,role,window.NightMarketCourse.lab?.curb,lean),StreetLayer.stand);
        renderer.mesh('soup',g=>I59Stalls.build(g,true,false),StreetLayer.stand);
        renderer.mesh('roundSign',g=>sign(g,true),StreetLayer.sign);
        if(patterns)renderer.mesh('bar',g=>I59Bar(g),StreetLayer.sign);
        for(const role of ['head','fruit','tea','end'])renderer.mesh('awning'+role,g=>I59Stalls.row(g,role),StreetLayer.stand);
        for(const id of ['solo','duo'])renderer.walking(id,g=>I59Guests.build(g,id==='duo'),I59Guests.walk);
        for(const id of ['pair','trio'])renderer.walking(id,g=>I59Chairs.build(g,id==='pair'?2:3),I59Chairs.walk,I59Chairs.tilt);
        for(const id of ['cases','greens'])renderer.walking(id,g=>I59Cart.build(g,id),I59Cart.walk);
        I59Snacks.plate=NightCourseOptions.plate;
        for(const args of I59Snacks.all)I59Snacks.food(...args);
    }
    // Stalls that stand in for some of the planner's picks. The planner's street stays the same.
    // Bake the wall behind and the booth together, keeping one lot per side.
    const lots={
        pinball(g,side,far){
            LongModels.lot(g,side,'alley',far);
            I59Pinball.build(g,side,far);
        }
    };
    if(fresh)Object.assign(lots,{
        balloon(g,side,far){
            g.place(side,0);
            NightBlock.backdrop(g,{id:'rings'},0);
            NightBalloon.draw(g,side,{far,less,sorted:festive});
        },
        oyster(g,side,far){I1Oyster.lot(g,side,{far,street:true,parts:{tray:false,steam:false}});},
        // The ring toss with its own shopkeeper, the black bear.
        rings(g,side,far){
            const {front,depths}=NightShops.types.rings, back=front+depths[1];
            g.place(side,0);
            NightBlock.backdrop(g,{id:'rings'},0);
            NightRings.draw(g,front,back,{distant:far,less,parts:{vendor:false,rings:!far}});
            I1Vendor.draw(g,NightRings.layout(front,back),{far});
        }
    });
    const odd={rings:'balloon','cutlet-shop':'oyster'};
    function shop(id,row){
        if(id==='tea')return row%3===0?'pinball':id;
        return fresh && row%2 && odd[id] || id;
    }
    // One visitor at a time: at least 24 m apart, more only around an arch. Never at the stalls
    // that stand in on odd rows, whose counters do not fit these two poses.
    const guest=(id,row)=>fresh && row.i%2===0 && (row.i%4===0 || row.busy) && (id==='rings' || id==='cutlet-shop');
    // Only the picture: the lane, speed and collision box stay those of the bear or boar it stands in for.
    // One of every three bikes, at a random place among them, counted as they come into view.
    function thirdRider(){
        const looks=new WeakMap();
        let met=0,place=0;
        return Object.assign(o=>{
            if(courier==='always')return !!o.bear;
            if(!o.bear && o.actor!=='boar')return false;
            if(!looks.has(o)){
                const turn=met%3;
                if(!turn){
                    const next=LongStreet.hash(Math.round(10*(o.zMeet??o.z)),met,31)%3;
                    place=met && place===2 && next===0?1:next;
                }
                looks.set(o,turn===place);
                met++;
            }
            return looks.get(o);
        },{reset(){met=0;}});
    }
    return {register,prop,rider:I59Boar,courier:courier?NightOtter:null,otter:courier && thirdRider(),snacks:I59Snacks,ramps:I59Ramps,
        roads:{queue:g=>I59Queue.build(g,'single',false,false,festive),cart:g=>I59Stalls.build(g,false,false),sign:g=>sign(g,false)},
        lettering(materials){
            I59Pinball.lettering(materials);   // needs the square atlas, so it goes first
            if(!fresh)return;
            I1Oyster.atlas(materials,{street:true});
            NightBalloon.lettering(materials);
        },
        lots,shop,guest,festive,
        guests:fresh?['cutlet-shop','rings']:[],
        drawGuest(g,side,id,far){
            g.place(side,0);
            I1Guest.draw(g,I1Guest.mount(id),{far});
        }
    };
}
