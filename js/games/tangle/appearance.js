/** Rendering-only palettes, segment color anchors and surface responses. */
(function(global){
 const palettes={
  harbor:{names:['Harbor · Inlet','港灣・深灣'],colors:['#264f69','#548f99','#b8d9d3','#eee7d7']},
  mist:{names:['Harbor · Sea mist','港灣・海霧'],colors:['#789eaf','#b2cecf','#e4eee7']},
  marina:{names:['Harbor · Marina','港灣・帆影'],colors:['#243d60','#6485aa','#e2d1ad']},
  pastel:{names:['Pastel','粉彩'],colors:['#889cbd','#b7cbbc','#d5b5b8','#eee3c9']},
  glass:{names:['Sea glass','海玻璃'],colors:['#82b6aa']},
  clay:{names:['Soft clay','柔陶'],colors:['#c8b2cc','#e3d8cb']},
  silver:{names:['Silver','銀'],colors:['#aebdca']},
  rose:{names:['Rose gold','玫瑰金'],colors:['#bd8278']},
  petrol:{names:['Petrol blue','深海藍'],colors:['#246779']},
  lagoon:{names:['Lagoon','潟湖'],colors:['#43b8ae','#70b7d3']},
  sherbet:{names:['Sherbet','果漾'],colors:['#ce719e','#efb27d']},
  pearl:{names:['Pearl','珍珠'],colors:['#a6accb']},
  mint:{names:['Mint pearl','薄荷珠光'],colors:['#a8c6b7']},
  rainbow:{names:['Rainbow','彩虹'],colors:['#d98292','#e9b578','#d4cf8c','#81baad','#81a9cb','#b09fc9'],ordered:true}
 };
 const presets={
  matte:{en:'Soft Matte',zh:'柔霧',material:[18,.12,0,0],mapping:'smooth',keys:['glass','clay','harbor']},
  classic:{en:'Classic',zh:'經典',material:[55,.42,0,1],mapping:'bands',keys:['harbor','mist','marina','pastel']},
  metallic:{en:'Metallic',zh:'金屬',material:[100,.8,1,2],mapping:'bands',keys:['silver','rose','petrol']},
  jelly:{en:'Jelly',zh:'果凍',material:[85,.6,0,3],mapping:'smooth',keys:['lagoon','sherbet','harbor']},
  iridescent:{en:'Iridescent',zh:'珠光',material:[95,.6,.3,4],mapping:'bands',keys:['pearl','mint']},
  gradient:{en:'Gradient',zh:'漸層',material:[65,.4,0,5],mapping:'smooth',keys:['harbor','mist','marina','pastel','rainbow']}
 };
 for(const p of Object.values(presets)){p.names=p.keys.map(k=>palettes[k].names);p.palettes=p.keys.map(k=>palettes[k].colors);}
 const rgb=c=>c.slice(1).match(/../g).map(x=>parseInt(x,16)/255);
 function get(name='classic',variant=0){const p=presets[name];if(!p||!Number.isInteger(variant)||variant<0||variant>=p.keys.length)throw new RangeError('Unknown appearance');const palette=palettes[p.keys[variant]];return {name,variant,material:p.material,mapping:p.mapping,ordered:!!palette.ordered,colors:palette.colors.map(rgb)};}
 // The same palette has exactly the same segment-center colors in every family.
 const sequence=[0,1,0,2,1,3,0,2,1,0,3,2,1,0,2,3,2,1];
 function color(a,i,count){return a.colors[(a.ordered?Math.floor(i*a.colors.length/count):sequence[i%sequence.length])%a.colors.length];}
 function anchors(a,i,count,closed){const index=k=>closed?(k+count)%count:Math.max(0,Math.min(count-1,k));return [-1,0,1].map(k=>color(a,index(i+k),count));}
 // Diagnostic CPU equivalent of the shader's centered smoothstep interpolation.
 function sample(a,i,arc,count,closed){const [prev,center,next]=anchors(a,i,count,closed);if(a.mapping!=='smooth')return center.slice();const left=arc<.5?prev:center,right=arc<.5?center:next,t=arc<.5?arc+.5:arc-.5,w=t*t*(3-2*t);return left.map((x,k)=>x+(right[k]-x)*w);}
 global.TangleAppearance={palettes,presets,get,color,anchors,sample};
})(typeof window==='undefined'?globalThis:window);
