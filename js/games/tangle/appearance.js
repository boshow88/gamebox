/** Rendering-only product palettes. No simulation or random frame state. */
(function(global){
 const presets={
  matte:{en:'Soft Matte',zh:'柔霧',material:[18,.12,0,0],palettes:[['#82b6aa'],['#c8b2cc','#e3d8cb']]},
  classic:{en:'Classic',zh:'經典',material:[55,.42,0,1],palettes:[['#176d77','#e5c49b','#d58069'],['#5e76a4','#b7cbbc','#d5b5b8','#eee3c9']]},
  metallic:{en:'Metallic',zh:'金屬',material:[120,.8,1,2],palettes:[['#aebdca'],['#bd8278'],['#246779']]},
  jelly:{en:'Jelly',zh:'果凍',material:[85,.6,0,3],palettes:[['#43b8ae','#70b7d3'],['#ce719e','#efb27d']]},
  iridescent:{en:'Iridescent',zh:'珠光',material:[95,.6,.3,4],palettes:[['#a6accb'],['#a8c6b7']]},
  rainbow:{en:'Rainbow Gradient',zh:'彩虹漸層',material:[65,.4,0,5],palettes:[['#a6c9df'],['#ceb4dc']]}
 };
 const names={matte:[['Sea glass','海玻璃'],['Soft clay','柔陶']],classic:[['Harbor','港灣'],['Pastel','粉彩']],metallic:[['Silver','銀'],['Rose gold','玫瑰金'],['Petrol blue','深海藍']],jelly:[['Lagoon','潟湖'],['Sherbet','果漾']],iridescent:[['Pearl','珍珠'],['Mint pearl','薄荷珠光']],rainbow:[['Daylight','日光'],['Twilight','暮光']]};
 for(const [key,p] of Object.entries(presets))p.names=names[key];
 const rgb=c=>c.slice(1).match(/../g).map(x=>parseInt(x,16)/255);
 function get(name='classic',variant=0){const p=presets[name];if(!p||!Number.isInteger(variant)||variant<0||variant>=p.palettes.length)throw new RangeError('Unknown appearance');return {name,variant,material:p.material,colors:p.palettes[variant].map(rgb)};}
 function color(a,i,count){const sequence=[0,1,0,2,1,3,0,2,1,0,3,2,1,0,2,3,2,1];return a.colors[(a.name==='classic'?sequence[i%sequence.length]:Math.floor(i*a.colors.length/count))%a.colors.length];}
 global.TangleAppearance={presets,get,color};
})(typeof window==='undefined'?globalThis:window);
