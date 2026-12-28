// Save only recipe IDs and user selections. Geometry and GPU resources stay out of saves.
const NightCatalog=(()=>{
    const recipes={
        squid:{name:'烤魷魚',structure:'squid',sign:'squid',product:'squid',action:'Grill',
            awning:'blue',actor:'shiba',outfit:'navy'},
        corn:{name:'烤玉米',structure:'squid',sign:'corn',product:'corn',action:'Grill',
            awning:'gold',actor:'rabbit',outfit:'red'},
        tofu:{name:'豆花店',structure:'tofu',sign:'bean',product:'tofu',action:'Serve',
            awning:'mint',actor:'rabbit',outfit:'teal'}
    };
    const awnings={
        blue:['345298','f4d4b0'],gold:['d66e1d','ffe6a5'],
        mint:['24887f','81d2aa'],red:['ac3742','ffdcaa']
    };
    // look=festive: plain cloth in the stall's own colour. Cutlets, balloons and the ring toss keep their stripes.
    const plain={squid:['345298','3b5ba4'],corn:['e3ae3c','ebb947'],tofu:['2c9a8a','35a594']};
    const outfits={
        navy:{Coat:'303357',Apron:'41466b',Strap:'526599'},
        teal:{Coat:'226c68',Apron:'46a18c',Strap:'68b39a'},
        red:{Coat:'822f38',Apron:'c24233',Strap:'ee8350'}
    };
    function preset(shop){
        const {actor,awning,outfit}=recipes[shop];
        return {shop,actor,awning,outfit,size:1,lantern:true,decor:true};
    }
    function defaults(){return [preset('squid'),preset('tofu')];}
    function parse(text){
        const value=JSON.parse(text);
        if(value?.version!==1 || !Array.isArray(value.stores) || value.stores.length!==2)
            throw Error('無法辨識這份配置');
        return value.stores.map(s=>{
            if(!s || ![s.shop,s.awning,s.outfit].every(v=>typeof v==='string')
                || !Object.hasOwn(recipes,s.shop) || !Object.hasOwn(awnings,s.awning)
                || !Object.hasOwn(outfits,s.outfit) || !['shiba','rabbit','blender','magpie','squirrel'].includes(s.actor)
                || ![0,1,2].includes(s.size) || typeof s.lantern!=='boolean' || typeof s.decor!=='boolean')
                throw Error('這份配置有無法使用的元件');
            const store=Object.fromEntries(Object.keys(preset(s.shop)).map(key=>[key,s[key]]));
            if(store.actor==='blender')store.actor='shiba';
            return store;
        });
    }
    const vendors=typeof NightVendors!=='undefined'?NightVendors:
        typeof module!=='undefined'?require('../assets/models/vendors/model'):{};
    const geometry=typeof NightGeometry!=='undefined'?NightGeometry:require('./night-geometry.js');
    const shift=(typeof NightLook!=='undefined'?NightLook:require('./night-look.js')).vendors;
    function street(id,side){
        const state=preset(id);
        if(shift!=='legacy'&&shift!=='classic'&&shift!=='festival'){
            if(id==='corn'&&side===1&&vendors.magpie)state.actor='magpie';
            if(id==='tofu'&&side===-1&&vendors.squirrel)state.actor='squirrel';
            if(shift==='navy'&&vendors[state.actor])state.outfit='navy';
        }
        if(shift==='festival'&&['rabbit','shiba'].includes(state.actor))state.outfit='red';
        return resolve(state);
    }
    function draw(actor,g,p,action,outfit,distant=false){
        const model=actor==='shiba'?NightShiba:vendors[actor];
        const far=vendors[actor];
        const parts=distant?[far.Far,far['Far'+action]]:[model.Body,model[action]];
        for(const part of parts){
            // Placed with the very same head origin, pose, handedness and UV atlas as the procedural character.
            const {points,faces}=geometry.readMesh(part,{full:220,uv:true}), face=part.materials.map(([role])=>role==='Face');
            const verts=points.map(pt=>{
                const v=p(...pt.xyz);
                v[3]=pt.light;
                if(face[pt.slot]) v.uv=pt.uv;
                return v;
            });
            for(const [a,b,c] of faces){
                const [role,color]=part.materials[points[a].slot];
                g.face(verts[a],verts[b],verts[c],null,outfit[role]??color,role==='Face'?(actor==='rabbit'?'host':'cook'):null,0);
            }
        }
    }
    function resolve(state) {
        const r=recipes[state.shop], actor=state.actor==='blender'?'shiba':state.actor;
        const legacy=(shift==='legacy'||state.legacy)&&state.actor!=='blender'&&['rabbit','shiba'].includes(actor);
        const loaded=actor==='shiba'?typeof NightShiba!=='undefined':vendors[actor];
        return {...r,...state,actor,stripes:awnings[state.awning],clothes:outfits[state.outfit],
            far:!!vendors[actor]?.Far && !!vendors[actor]['Far'+r.action],model:!legacy&&loaded?draw.bind(null,actor):null};
    }
    return {street,recipes,awnings,plain,outfits,preset,defaults,parse,resolve};
})();
if(typeof module!=='undefined') module.exports=NightCatalog;
