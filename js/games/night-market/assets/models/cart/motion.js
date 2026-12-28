'use strict';
const I59Cart=(()=>{
    // Bake chassis and cargo into the same draw. Only wheels and legs need to move.
    function build(g,id){
        const part=name=>appendTrafficModel(g,{parts:{[name]:CartParts[name]}});
        g.contact(0,.006,.89,.53,.89,'302852');
        part('Dolly');part('Ox');part(id==='cases'?'Cases':'Greens');
        return ['Tyres','Left','Right'].map(name=>{
            const start=g.opaqueCount()*11;
            part(name);
            return {start,end:g.opaqueCount()*11};
        });
    }
    function wheels({rest,pose},{start,end},d){
        const a=-d/.135,c=Math.cos(a),s=Math.sin(a);
        for(let i=start;i<end;i+=11){
            const axle=rest[i+2]<.5?.193:.895;
            const y=rest[i+1]-.135,z=rest[i+2]-axle;
            pose[i+1]=.135+c*y-s*z;
            pose[i+2]=axle+s*y+c*z;
        }
    }
    function step({rest,pose},part,cycle){
        const {start,end}=part;
        const p=cycle-Math.floor(cycle),h=2*p-1;
        const lift=p<.5?0:.103*Math.sin(h*Math.PI)**2;
        const dz=p<.5?.88*(p-.25):.22-.44*h*h*(3-2*h);
        for(let i=start;i<end;i+=11){
            const weight=Math.min(1,Math.max(0,(.72-rest[i+1])/.55));
            pose[i+1]=rest[i+1]+lift*weight;
            pose[i+2]=rest[i+2]+dz*weight;
        }
        part.dz=dz;
        return lift;
    }
    function walk(mesh,parts,d){
        wheels(mesh,parts[0],d);
        step(mesh,parts[1],d/.88);
        step(mesh,parts[2],d/.88+.5);
    }
    return {build,walk,wheels,step};
})();
