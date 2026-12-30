// Mesh library authored in Blender in modeling/yard.py. Coordinates match the simulation.
window.Seaport=(()=>{
 const T=THREE, atlas=new Map(),transform=new T.Object3D(),matrix=new T.Matrix4()
 const key=new T.DirectionalLight(0xc9dcff,.31)
 key.position.set(55,62,100);scene.add(key)
 const ambient=scene.children.find(o=>o.isHemisphereLight)
 ambient.color.setHex(0xd4edff);ambient.groundColor.setHex(0x71858c);ambient.intensity=1.15
 const hullPaint=new T.MeshStandardMaterial({vertexColors:true,metalness:.14,roughness:.56})
 hullPaint.userData.library=true
 const wharfPaint=new T.MeshStandardMaterial({vertexColors:true,metalness:.16,roughness:.72})
 wharfPaint.userData.library=true;maskStructure(wharfPaint)
 let ready=false,city=null,hero=null,crew=[],lamps=[],beacons=[],spin,pennant,lastTime=-1,homeTime=0
 let previousQuality=-1,throttle=0,frames=0,previousStamp=0,scale=1,ratio=0
 const skyReady=()=>window.Baylight?.ready
 const data=Promise.all([fetch('dock.bin').then(r=>r.arrayBuffer()),fetch('dock.json').then(r=>r.json())]).then(([buf,items])=>{
  for(const [name,[offset,n,ic]] of Object.entries(items)){
   const a=new T.InterleavedBuffer(new Float32Array(buf,offset,9*n),9)
   const geo=new T.BufferGeometry()
   for(const [i,key] of ['position','normal','color'].entries())geo.setAttribute(key,new T.InterleavedBufferAttribute(a,3,i*3))
   geo.setIndex(new T.BufferAttribute(new Uint32Array(buf,offset+n*36,ic),1))
   geo.computeBoundingSphere();geo.userData.library=true
   atlas.set(name,geo)
  }
  ready=true;return true
 }).catch(e=>{console.error('Dock kit',e);return false})
 function mesh(name,group,x,y,z,rot=0,scale=1,shore=false){
  const obj=new T.Mesh(atlas.get(name),shore?wharfPaint:hullPaint)
  obj.position.set(x,y,z);obj.rotation.y=rot;obj.scale.setScalar(scale);obj.name=name
  obj.castShadow=obj.receiveShadow=true;group.add(obj);return obj
 }
 function hull(id){
  if(!player.userData.meshy)return
  hero=player;spin=pennant=null
  const config={
   asd:[1.99,7.4,3.98,2.97,13.43,0,1.78],
   singleAsd:[1.75,8.5,3.95,3.28,15.75,-.76,1.56],
   twin:[1.87,8.1,4.08,3.17,13.72,.12,2.04],
   single:[2.36,8,4.22,3.06,18.98,-.71,2.15]
  }[id]
  if(!config)return
  const [y,z,x,rail,height,mast,back]=config
  const deck=new T.Group();deck.name='deck hardware';player.add(deck)
  if(lastTier>0&&atlas.has('fittings_'+id))mesh('fittings_'+id,deck,0,0,0)
  mesh('winch',deck,0,y-.12,z,0,1.13)
  for(const side of [-1,1]){
   mesh('bitts',deck,side*2.77,back,11.08,side*.18,.87)
   mesh('lifering',deck,side*x,rail,3.26)
   const lamp=new T.Mesh(new T.SphereGeometry(.099,8,5),new T.MeshBasicMaterial({color:side>0?0x5df3a3:0xff4022}))
   lamp.position.set(x*side,rail+.48,3.25);deck.add(lamp)
  }
  spin=mesh('radar',deck,0,height+.12,mast)
  pennant=mesh('pennant',deck,.03,height-.93,mast,0,1.2)
  const model=player.children[0]
  if(model?.isMesh){
   model.receiveShadow=true
   model.material.envMapIntensity=.42
   model.material.roughness=.85
   model.material.metalness=.55
   model.material.normalScale?.set(.86,.86)
  }
 }
 function walkway(l){
  const paths=[]
  const clear=(x,z)=>HarborGeometry.containsLand(l,x,z)&&
   !l.facilities.some(f=>{
    const c=Math.cos(f.h),s=Math.sin(f.h),a=x-f.x,b=z-f.y
    return Math.abs(a*c+b*s)<f.w*.5+2&&Math.abs(b*c-a*s)<f.d*.5+2
   })
  const focus=home.open&&l.stageNo===1?{x:0,y:75}:l.spawn
  for(const [x,z,u,v] of l.shorelines){
   const d=Math.hypot(x-u,z-v);if(d<22)continue
   const c=(u-x)/d,n=(v-z)/d
   const mx=(x+u)/2,mz=(z+v)/2
   if(mx<=l.bounds.minX+1||mx>=l.bounds.maxX-1||mz<=l.bounds.minY+1||mz>=l.bounds.maxY-1)continue
   const side=HarborGeometry.containsLand(l,mx-2*n,mz+2*c)?1:-1
   const point=(t,off)=>[x+c*t-n*off*side,z+n*t+c*off*side]
   let start=0
   for(let j=5;j<=d-3;j+=1){
    const safe=clear(...point(j,3.25))&&clear(...point(j,3.97))&&clear(...point(j,2.76))
    if(!start&&safe)start=j
    if(!safe||j+1>d-3){
     if(start&&j-start>=11){
      const [a,b]=point((start+j-1)/2,3.25)
      paths.push({a,b,c,n,side,point,len:j-start-2,mid:(start+j-1)/2,dist:Math.hypot(a-focus.x,b-focus.y)})
     }
     start=0
    }
   }
  }
  return paths.sort((a,b)=>a.dist-b.dist)
 }
 let activities=[]
 // The fairleads are in the ship's coordinate system. Pick an actual bollard
 // on the landward side near each, with a slight catenary below the chord.
 const liveries=new Map()
 const decals=new Map()
 let labels
 // Each cell is a complete twenty-foot side panel, including small inspection
 // legends. Keep clean margins so the next cell never leaks into the ribs.
 function freightLabels(){
  if(labels)return labels
  const c=document.createElement('canvas');c.width=1536;c.height=1536
  const g=c.getContext('2d')
  const brands=['EAST PIER','PORTLINE','TIDAL','METRO SEA','BLUE SOUND','SEAMARK','EAST PIER','','COASTAL','TIDAL','SOUTH BAY','PORTLINE','SOUND','PACIFIC','','METRO SEA']
  for(const [i,brand] of brands.entries()){
   g.save()
   g.translate((i%2)*768,Math.floor(i/2)*192)
   if(brand){
    g.fillStyle=['#fff7ce','#f6f1df','#f2eae0','#e9f2e8'][i%4]
    g.textAlign='center'
    const condensed=i%3===1
    g.font=(i%2?'italic ':'')+'900 '+(condensed?44:53)+'px Arial, sans-serif'
    const shift=i%3===0?34:0
    g.fillText(brand,361+shift,107,396)
    if(shift){
     for(let k=0;k<3;k++){
      g.fillStyle=k===0?'#ffc531':'#efebd9'
      g.beginPath();g.moveTo(144+k*15,107);g.lineTo(159+k*15,72)
      g.lineTo(171+k*15,72);g.lineTo(156+k*15,107);g.fill()
     }
    }
    if(condensed){
     g.fillStyle='#fbbb42';g.fillRect(166,117,394,3)
     g.textAlign='right';g.font='bold 12px Arial';g.fillText('INTERMODAL',560,136)
    }
   }
   g.textAlign='left';g.fillStyle='#fff6d5'
   g.font='bold 15px Consolas, monospace'
   g.fillText(['BLSU','TEKU','SBCU','PLNU'][i%4]+' '+(137346+8737*i)+' '+(i%9),613,36,126)
   g.strokeStyle='#fff6d5';g.lineWidth=1.25;g.strokeRect(721,21,15,18)
   g.fillText('22G1',614,55)
   g.fillRect(614,63,66,2);g.fillRect(614,69,47,2)
   g.save();g.translate(658,114);g.rotate(Math.PI*.25)
   g.fillStyle=i%4===0?'#ea9d17':'#eae0bd';g.fillRect(-12,-12,24,24)
   g.strokeStyle='#34281a';g.strokeRect(-10,-10,20,20)
   g.restore()
   g.fillStyle='#272e2d'
   for(const x of [57,699]){
    g.fillRect(x-4,144,23,18)
    g.fillStyle='#9f9e87'
    for(let j=0;j<3;j++)g.fillRect(x,148+j*4,15,1.5)
    g.fillStyle='#272e2d'
   }
   g.fillStyle='#efe7c9'
   for(let j=0;j<5;j++)g.fillRect(42,52+j*5,46-(j%3)*8,1.78)
   for(const x of [24,686]){
    g.fillStyle='#e6ad37';g.fillRect(x,11,58,9)
    g.fillStyle='#27231d'
    for(let k=0;k<4;k++){
     g.beginPath();g.moveTo(x+k*14,20);g.lineTo(x+k*14+6,11)
     g.lineTo(x+k*14+12,11);g.lineTo(x+k*14+6,20);g.fill()
    }
   }
   g.restore()
  }
  labels=new T.CanvasTexture(c);labels.anisotropy=4
  return labels
 }
 function boxPaint(variant){
  if(decals.has(variant))return decals.get(variant)
  const map=freightLabels()
  const cargo=new T.MeshStandardMaterial({vertexColors:true,roughness:.54,metalness:.19})
  cargo.userData.library=true;maskStructure(cargo)
  const mask=cargo.onBeforeCompile
  cargo.customProgramCacheKey=()=>'intermodal-finish-45'
  cargo.onBeforeCompile=(s,r)=>{
   mask(s,r)
   s.uniforms.brand={value:map}
   s.uniforms.manifest={value:variant}
   s.uniforms.wear={value:Baylight.paint.oxidized||Baylight.paint.quay}
   s.uniforms.loadN={value:Baylight.paint['steel-n']||Baylight.paint['apron-normal']}
   s.uniforms.scratches=water.material.uniforms.grain
   s.vertexShader='varying vec3 loadP,loadNormal;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nloadP=position;loadNormal=normal;')
   s.fragmentShader='varying vec3 loadP,loadNormal;uniform sampler2D brand,wear,loadN,scratches;uniform float manifest;\n'+s.fragmentShader
    .replace('#include <color_fragment>',`#include <color_fragment>
     vec3 p=loadP;
     vec2 o=vec2((p.z+18.34)/6.11,(p.y-6.171)/2.56);
     vec2 panel=fract(o+.5)-.5,loc=floor(o+.5);
     float slot=mod(7.*loc.x+loc.y*5.+step(.0,p.x)*3.+manifest*5.,16.);
     vec2 local=vec2(.5-panel.x*sign(p.x)*1.019,.5+panel.y*1.026);
     vec2 cell=vec2(mod(slot,2.),7.-floor(slot*.5));
     vec4 ink=texture2D(brand,(cell+clamp(local,.004,.996))*vec2(.5,.125));
     float printMask=step(4.79,abs(p.x))*smoothstep(.12,.91,abs(loadNormal.x));
     vec2 uv=vec2(p.z+.73*p.x,p.y-.145*p.x)+vec2(slot*.849,manifest);
     uv+=p.x*vec2(.83,.51)*abs(loadNormal.z);
     uv.y+=p.x*abs(loadNormal.y);
     vec3 iron=texture2D(wear,uv*.223).rgb;
     vec3 runoff=texture2D(scratches,uv*vec2(.068,.0054)).rgb;
     float grit=texture2D(scratches,uv*.189).b;
     float edge=smoothstep(.376,.492,max(abs(panel.x),abs(panel.y)));
     float flecks=smoothstep(.67,.886,.53*iron.r+.34*grit+.24*runoff.r+.194*edge);
     float stain=smoothstep(.53,.848,runoff.x*.53+iron.r*.58+.13*edge);
     float line=abs(fract((p.z+21.07)/.42+.5)-.5);
     float fold=1.-smoothstep(.15,.24,line);
     float ribs=smoothstep(.03,.051,abs(p.x)-4.835);
     float cavity=printMask*(1.-ribs)*(.57+.33*fold);
     float dye=fract(slot*.381+manifest*.57);
     vec3 baseTone=diffuseColor.rgb;
     float whiteBox=step(.53,baseTone.b/max(.001,baseTone.r))*step(.17,baseTone.r);
     if(manifest>0.){
      vec3 alternate=dye<.25?vec3(.026,.068,.145):dye<.48?vec3(.43,.111,.046):dye<.77?vec3(.031,.145,.146):vec3(.575,.511,.433);
      float swap=step(.4,fract(slot*.713));
      baseTone=mix(baseTone,alternate,swap*.82);
      whiteBox=mix(whiteBox,step(.77,dye),swap);
     }
     vec3 lettering=ink.rgb*ink.rgb;
     lettering=mix(lettering,vec3(.016,.048,.101),.89*whiteBox);
     baseTone=mix(baseTone,lettering,ink.a*printMask*(.892-.32*flecks));
     baseTone*=.89+.21*dye+.54*(iron.r-.45)+.115*(grit-.5)-.24*edge-.22*cavity;
     float endFace=smoothstep(.85,.95,abs(loadNormal.z));
     float roof=smoothstep(.85,.95,abs(loadNormal.y));
     float xBay=fract(p.x/2.445)-.5;
     float door=abs(xBay);
     float lip=1.-smoothstep(.008,.017+fwidth(xBay),door);
     float rail=smoothstep(.426,.462,door);
     float recess=smoothstep(.36,.451,abs(panel.y));
     float bead=1.-smoothstep(.007,.017+fwidth(xBay),abs(door-.336));
     float girder=1.-smoothstep(.075,.177+fwidth(line),line);
     float ribsTop=roof*girder*(1.-rail);
     float lock=endFace*bead*(1.-recess);
     baseTone*=1.-.411*lip*endFace-.136*ribsTop-.32*endFace*recess-.14*rail*(roof+endFace);
     baseTone=mix(baseTone,vec3(.28,.31,.31),lock*.64);
     float grease=clamp(.31*stain+.65*flecks,.0,1.);
     diffuseColor.rgb=mix(baseTone,vec3(.192,.052,.015),grease*.71);
     diffuseColor.rgb*=1.-.23*stain;`)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     roughnessFactor=clamp(.47+.24*grease+.23*(grit-.5)+.14*cavity+.133*roof-.19*lock,.31,.83);`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
     vec2 tooth=texture2D(loadN,uv*.217).rg-.5;
     normal=normalize(normal+vec3(tooth,0.)*(.19+.33*grease));`)
  }
  decals.set(variant,cargo)
  return cargo
 }
 let plating
 // Pack run-off from specific fittings, chipped paint and dark wet streaks
 // into one shared atlas. A separate half is painted for each broadside.
 function shellWeather(){
  if(plating)return plating
  const c=document.createElement('canvas');c.width=2048;c.height=512
  const g=c.getContext('2d')
  g.fillStyle='#000';g.fillRect(0,0,c.width,c.height)
  let state=65431
  const rnd=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
  for(const side of [-1,1]){
   g.save()
   g.translate(1024,side>0?248:504);g.scale(32,-32)
   g.beginPath();g.rect(-32,-.23,64,7.91);g.clip()
   g.globalCompositeOperation='lighter'
   function bleed(z,y,len,width,power){
    // A broad damp undercoat followed by tapered trails from the rim.
    for(let i=0;i<13;i++){
     const u=(rnd()-.5)*2
     const x=z+u*width,v=y+(rnd()-.47)*.075
     const l=len*(1.03-.41*Math.abs(u))*(.42+.84*rnd())
     const half=i<2?width*.64:.006+.035*rnd()**2
     const gradient=g.createLinearGradient(x,v,x,v-l)
     const color=i<2?'92,8,182':i%4?'255,0,62':'126,59,92'
     gradient.addColorStop(0,'rgba('+color+',.92)')
     gradient.addColorStop(.38,'rgba('+color+',.52)')
     gradient.addColorStop(1,'rgba('+color+',0)')
     g.fillStyle=gradient;g.globalAlpha=power*(i<2?.39:.34+.61*rnd())
     const warp=(rnd()-.5)*.035
     g.beginPath();g.moveTo(x-half,v);g.lineTo(x+half,v)
     g.lineTo(x+half*.6+warp,v-l*.51);g.lineTo(x+warp,v-l)
     g.lineTo(x-half*.52+warp,v-l*.65);g.fill()
    }
    for(let i=0;i<27;i++){
     g.globalAlpha=power*(.23+.62*rnd())
     g.fillStyle=i%4?'#ff081d':'#648899'
     g.fillRect(z+(rnd()-.5)*width*2.7,y-len*rnd()**3*.27+.032,.013+rnd()*.068,.009+rnd()*.048)
    }
   }
   // Anchor hawse, paired mooring chocks, scuppers and a pilot ladder.
   for(const [z,y,l,w] of [[-26,4.08,3.85,.57],[-21.6,4.84,2.43,.25],[-20.4,4.78,2.96,.18],
       [-11.64,4.51,2.64,.132],[-4.42,4.11,1.76,.14],[1.38,4.1,2.1,.155],
       [9.29,4.69,2.5,.121],[10.07,4.69,2.15,.156],[13.52,4.28,2.43,.162],
       [19.06,4.65,2.14,.23],[22.51,4.72,2.6,.21],[23.48,4.74,2.18,.18],[27.21,4.48,1.8,.08]]){
    bleed(z,y,l,w,.78+.22*rnd())
   }
   for(let i=0;i<96;i++){
    const z=rnd()*52-25.5
    bleed(z,4.59+Math.max(0,-z-16)**2*.008+Math.max(0,z-19)*.034,.34+rnd()**2*2.26,.018+.082*rnd(),.21+.53*rnd())
   }
   // Tangential abrasions in the fender zone break up the straight welds.
   for(let i=0;i<287;i++){
    const z=rnd()*57-28.5,h=i%2?.19+rnd()*.53:.86+rnd()**1.6*2.71
    const l=.21+rnd()**3*1.95,slope=(rnd()-.5)*.21
    for(let j=0;j<11;j++){
     g.globalAlpha=.12+.57*rnd()
     g.fillStyle=j%3?'#843712':'#0193a8'
     const x=rnd()*l
     g.fillRect(z+x,h+slope*x+.123*rnd(),.036+.248*rnd(),.008+rnd()*.033)
    }
   }
   g.restore()
  }
  plating=new T.CanvasTexture(c);plating.anisotropy=4
  return plating
 }
 function coasterPaint(col){
  if(liveries.has(col))return liveries.get(col)
  const paint=new T.MeshStandardMaterial({vertexColors:true,metalness:.214,roughness:.48})
  paint.userData.library=true;maskStructure(paint)
  const mask=paint.onBeforeCompile
  paint.customProgramCacheKey=()=>'coaster-45'
  paint.onBeforeCompile=(shader,r)=>{
   mask(shader,r)
   const w=water.material.uniforms
   Object.assign(shader.uniforms,{metalOx:{value:Baylight.paint.oxidized||Baylight.paint.quay},
    metalN:{value:Baylight.paint['steel-n']||Baylight.paint['apron-normal']},
    weathered:{value:shellWeather()},skyWindow:w.skyTex,dry:{value:new T.Color(col)},
    grain:w.grain,sunDir:w.sunDir,solarTone:w.solarTone,mood:w.waterLook})
   shader.vertexShader='varying vec3 steelP,flatN,plateAxis;\n'+shader.vertexShader
    .replace('#include <begin_vertex>',`#include <begin_vertex>
     steelP=position;flatN=normal;
     plateAxis=normalMatrix*(abs(normal.y)<.95?vec3(0.,1.,0.):vec3(1.,0.,0.));`)
   shader.fragmentShader=`varying vec3 steelP,flatN,plateAxis;
    uniform vec3 dry,sunDir,solarTone;
    uniform sampler2D grain,metalOx,metalN,skyWindow,weathered;
    uniform vec4 mood;
    vec3 wheelhouseMirror(vec3 r){
     float a=atan(r.x,-r.z)-atan(sunDir.x,-sunDir.z);
     float center=mood.x>1.5?.6:mood.x>.5?.618:.705;
     float h=max(.0,r.y);
     float y=.516+(h-sunDir.y)*(.353+.123*mood.y);
     y=mix(y,.514+h*.429,smoothstep(.15,.34,sunDir.y));
     if(mood.x>1.5)y=.501+asin(min(.9999,h))*.31831;
     if(mood.x>2.5)y=.505+h*.74;
     vec3 c=texture2D(skyWindow,vec2(center+a*.159155,clamp(y,.51,.982)),.77).rgb;
     vec3 sea=mix(vec3(.018,.06,.082),vec3(.083,.18,.244),smoothstep(-.52,.03,r.y));
     return mix(sea,c*c,smoothstep(-.115,.045,r.y));
    }
   `+shader.fragmentShader
    .replace('#include <color_fragment>',`#include <color_fragment>
     vec3 p=steelP;
     float level=p.y;
     float bow=max(.0,-p.z-16.);
     float sheer=bow*bow*.008+max(.0,p.z-19.)*.034;
     float h=level-sheer*clamp((level-.5)/4.4,.0,1.);
     float wall=1.-smoothstep(.59,.97,abs(flatN.y));
     float sideMask=smoothstep(.17,.54,abs(flatN.x));
     float shell=wall*(1.-smoothstep(4.76,4.88,h));
     float sides=shell*smoothstep(.817,.89,h)*(1.-smoothstep(4.535,4.608,h));
     float house=smoothstep(4.85,5.17,h);
     vec2 q=vec2(p.z+.46*p.x,level);
     vec2 coords=vec2(p.z+p.x*.79,level+.13*p.x+.013*p.z)*.141;
     vec3 stains=texture2D(metalOx,coords).rgb;
     vec2 rainfall=texture2D(grain,q*vec2(.046,.005)).rg;
     vec2 grit=texture2D(grain,q*.179).gb;
     vec2 broad=texture2D(grain,q*vec2(.0033,.0027)).rg;
     vec2 offset=vec2(rainfall.x-.5,grit.y-.5)*.061;
     vec2 uvShell=vec2(.5+(p.z+offset.x)/64.,(.25+clamp(level+offset.y,.0,7.62))/16.);
     uvShell.y+=step(.0,p.x)*.5;
     vec3 drip=texture2D(weathered,uvShell).rgb*shell*sideMask;
     float damp=1.-smoothstep(.15,.75,h+.19*(rainfall.r-.5));
     vec3 col=diffuseColor.rgb;
     // Only actual wheelhouse glass and cabin ports receive a sky image.
     float bridge=step(14.81,p.z)*step(p.z,24.61);
     float hoistCab=step(-6.6,p.z)*step(p.z,-4.4)*step(9.18,level)*step(level,10.72);
     float cabin=wall*max(bridge,hoistCab)*house;
     float glassType=step(3.21,col.g/max(.0001,col.r))*step(1.33,col.b/max(.0001,col.g));
     float windowPane=glassType*cabin;
     float warmLight=step(.29,col.r)*step(2.12,col.g/max(.002,col.b))*step(.074,col.b)*step(5.,level);
     float whiteTrim=smoothstep(.27,.54,col.r);
     col=mix(col,dry*(.42+col.b*4.7),sides*.667*(1.-whiteTrim));
     col*=1.+.173*house;
     col*=clamp(.91+.197*broad.x+.088*(grit.x-.5)+.625*(stains.r-.482),.59,1.36);
     // Offset adjacent shell courses. Blur seams once below a pixel.
     float width=max(.008,min(.228,fwidth(p.z)+fwidth(level)));
     vec2 panel=vec2((p.z+.21*p.x)*.143+floor(h*.74)*.492,h*.74);
     vec2 edge=(.5-abs(fract(panel)-.5))*vec2(7.,1.35);
     float closest=min(edge.x,edge.y);
     float seam=(1.-smoothstep(.005,.022+width*.46,closest))*(1.-smoothstep(.06,.22,width));
     float beads=(1.-smoothstep(.003,.016+width*.41,abs(closest-.037)))*(1.-smoothstep(.03,.17,width));
     float dent=sin(panel.x*6.283)*sin(panel.y*6.283);
     col*=1.+sides*(.031*dent-.233*seam+.131*beads);
     float broken=smoothstep(.549,.858,.52*stains.r+.32*grit.x+.23*rainfall.x+.17*seam);
     float crust=smoothstep(.54,.882,.66*rainfall.g+.23*grit.g+.21*broad.y);
     float scale=shell*(.067*crust+.19*broken+.093*seam*broken);
     float corrosion=clamp(drip.r*(.51+.82*rainfall.r+.46*(grit.g-.5))+scale,.0,1.);
     vec3 oxide=mix(vec3(.366,.097,.026),vec3(.107,.021,.006),smoothstep(.43,.88,corrosion));
     col=mix(col,oxide,corrosion*.9);
     col=mix(col,vec3(.495,.45,.331),drip.g*(.25+.43*grit.r));
     col*=1.-.29*drip.b-.094*shell*rainfall.x;
     float tide=shell*(1.-smoothstep(.067,.249,abs(level-.31+.084*(broad.x-.5))));
     col*=1.-.35*damp;
     col+=tide*vec3(.052,.061,.032)*(.28+broken+.31*grit.r);
     float lip=exp(-abs(h-4.52)*9.)*shell;
     float canopy=abs(fract((level-4.85)*.451)-.5)*2.;
     col*=1.-.32*smoothstep(.47,1.,canopy)*cabin-.297*lip;
     diffuseColor.rgb=col;`)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     roughnessFactor=clamp(.495+.148*(broad.y-.5)+.124*(grit.y-.5)+.24*corrosion-.16*drip.b-.215*damp,.219,.881);
     roughnessFactor=mix(roughnessFactor,.135,windowPane);`)
    .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
     metalnessFactor=clamp(.197+.114*beads-.16*corrosion+.16*windowPane,.046,.39);`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
     vec2 patina=texture2D(metalN,coords).rg-.5;
     vec3 upright=normalize(plateAxis);
     vec3 along=cross(normal,upright);
     vec2 ripples=patina*(.153+.343*corrosion+.096*broken);
     ripples+=vec2(.009*dent,.014*(beads-seam))*sides;
     normal=normalize(normal+(along*ripples.x+upright*ripples.y)*(1.-windowPane));`)
    .replace('#include <opaque_fragment>',`
     vec3 eye=normalize(vViewPosition);
     vec3 refl=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
     float f=pow(1.-clamp(dot(eye,normal),0.,1.),3.);
     float sunDot=clamp(dot(refl,sunDir),0.,1.);
     float day=smoothstep(.034,.095,sunDir.y);
     vec3 skyColor=mix(vec3(.009,.035,.052),vec3(.226,.455,.643),smoothstep(-.14,.51,refl.y));
     skyColor+=solarTone*(.55*pow(sunDot,18.)+1.68*pow(sunDot,241.));
     outgoingLight+=skyColor*(.16*f+.029*damp)*(.37+.67*shell)*(.16+.84*day)*(1.-.86*corrosion);
     if(windowPane>.15){
      vec3 seen=wheelhouseMirror(refl);
      float pane=fract(sin(floor(q.x*.85)+floor(level*.44)*9.41)*229.473);
      vec3 coating=vec3(.53,.759,.89)*(.32+.79*f)*(.69+.41*pane);
      vec3 dark=vec3(.007,.016,.025)+seen*coating*(.088+.98*day);
      dark+=vec3(.033,.069,.089)*smoothstep(12.4,13.65,level)*day*(.55+.54*pane);
      dark+=solarTone*(2.82*pow(sunDot,222.)+.24*pow(sunDot,17.))*day;
      dark+=vec3(.99,.593,.227)*(.012+.357*(1.-day))*step(.724,pane);
      outgoingLight=mix(outgoingLight,dark,.895*windowPane);
     }
     outgoingLight+=solarTone*warmLight*(.34+.33*mood.y);
     #include <opaque_fragment>`)
  }
  liveries.set(col,paint)
  return paint
 }
 function moorings(l,district){
  const bollards=[]
  for(const [x,z,u,v] of l.shorelines){
   const d=Math.hypot(u-x,v-z)
   if(d<12)continue
   const c=(u-x)/d,sn=(v-z)/d,m=(u+x)*.5,n=(v+z)*.5
   if(m<=l.bounds.minX+.1||m>=l.bounds.maxX-.1||n<=l.bounds.minY+.1||n>=l.bounds.maxY-.1)continue
   const land=HarborGeometry.containsLand(l,m-2*sn,n+2*c)?1:-1
   for(let a=4;a<d-2;a+=10)bollards.push([x+c*a-sn*1.55*land,z+sn*a+c*1.55*land])
  }
  const ropes=[]
  for(const ship of world.children){
   const o=ship.userData?.berth
   if(!o?.moored||o.type!=='ship')continue
   const c=Math.cos(o.h),sn=Math.sin(o.h),large=o.l>=52
   if(large){
    const i=parseInt(o.id.split('-').pop(),10)
    const load=l.district===5?'tanker':(l.district===8||l.district===6)?'holds':
     l.district===1&&i%4===0?'tanker':i%2===1?'holds':'containers'
    disposeTree(ship);ship.scale.setScalar(1);delete ship.userData.trim
    const base=mesh('coaster',ship,0,0,0,0,1,true)
    base.material=coasterPaint(o.color||'#18334c')
    const cargo=mesh(load,base,0,0,0,0,1,true)
    cargo.material=load==='containers'?boxPaint(((i>>>1)+l.stageNo)%3):base.material
    if(lastTier===2)window.Freight?.equip(base,load,o)
    base.scale.set(o.w/12,o.w/12,o.l/60)
   }
   for(const dir of [-1,1]){
    const f=(large?(dir===1?23:-21)/60:dir*.309)*o.l
    let best=10.2,start,end
    for(const sign of [-1,1]){
     const a=sign*(large?.399:.405)*o.w
     for(const [x,z] of bollards){
      const vx=x-o.x,vz=z-o.y
      const dx=c*vx+sn*vz,dy=c*vz-sn*vx
      if(sign*dx<o.w*.5||Math.abs(dy-f)>7.9)continue
      const dist=Math.hypot(dx-a,dy-f)-Math.min(1.7,.37*dir*(dy-f))
      if(dist>=best)continue
      best=dist;start=new T.Vector3(a,large?o.w*.465:o.w*.341,f);end=new T.Vector3(dx,3.52,dy)
     }
    }
    if(!start)continue
    // The fairlead is hull-local. The bollard stays fixed in chart space.
    const length=start.distanceTo(end)
    end.set(o.x+c*end.x-sn*end.z,end.y,o.y+sn*end.x+c*end.z)
    ropes.push({ship,start,end,length})
   }
  }
  if(!ropes.length)return
  // One streaming cable mesh for the whole quay. A parabolic approximation
  // models small sag. No reallocation as the hull pitches around the fairlead.
  const sides=6,steps=10,n=ropes.length*sides*(steps+1)
  const g=new T.BufferGeometry(),ix=[]
  const attr=()=>new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage)
  const points=attr(),norm=attr(),sine=[],cosine=[]
  for(let a=0;a<sides;a++){
   sine.push(Math.sin(a*Math.PI*2/sides));cosine.push(Math.cos(a*Math.PI*2/sides))
  }
  for(let j=0;j<ropes.length;j++)for(let k=0;k<steps;k++)for(let a=0;a<sides;a++){
   const v=(j*(steps+1)+k)*sides,i=v+a,h=v+(a+1)%sides
   ix.push(i,h,i+sides,h,h+sides,i+sides)
  }
  g.setAttribute('position',points);g.setAttribute('normal',norm);g.setIndex(ix)
  const cable=new T.Mesh(g,new T.MeshStandardMaterial({color:0xb8986d,roughness:.87}))
  cable.name='Quay lines';cable.frustumCulled=false;cable.receiveShadow=true;district.add(cable)
  const from=new T.Vector3()
  activities.push(()=>{
   let pos=0
   for(const r of ropes){
    const ship=r.ship
    from.copy(r.start).multiply(ship.scale).applyQuaternion(ship.quaternion).add(ship.position)
    const x=r.end.x-from.x,y=r.end.y-from.y,z=r.end.z-from.z
    const run=Math.max(.001,Math.sqrt(x*x+z*z)),span=Math.sqrt(run*run+y*y)
    const sag=Math.min(.85,Math.max(.043,.04*run+.59*(r.length-span)))
    const ux=x/run,uz=z/run
    for(let j=0;j<=steps;j++){
     const u=j/steps,dy=y-4*sag*(1-2*u),d=1/Math.sqrt(run*run+dy*dy)
     const xx=from.x+x*u,yy=from.y+y*u-4*sag*u*(1-u),zz=from.z+z*u
     for(let a=0;a<sides;a++){
      const nx=-uz*cosine[a]+ux*dy*d*sine[a],ny=-run*d*sine[a],nz=ux*cosine[a]+uz*dy*d*sine[a]
      norm.setXYZ(pos,nx,ny,nz)
      points.setXYZ(pos++,xx+nx*.046,yy+ny*.046,zz+nz*.046)
     }
    }
   }
   points.needsUpdate=norm.needsUpdate=true
  })
 }
 function equipment(l,q,district,paths){
  if(l.barge&&!window.StageCoop){
   const mark=new T.Group()
   const white=new T.MeshBasicMaterial({color:0xfffcee,transparent:true,opacity:.93,side:T.DoubleSide,depthTest:false})
   const ring=new T.Mesh(new T.RingGeometry(6.75,7,64),white)
   ring.rotation.x=-Math.PI/2;mark.add(ring)
   const pointer=new T.Mesh(new T.ConeGeometry(1.12,2.44,3),white)
   pointer.rotation.x=-Math.PI/2;pointer.position.z=-5.43;mark.add(pointer)
   district.add(mark)
   activities.push(()=>{
    mark.visible=!home.open&&!!s.barge&&!s.barge.connected
    if(mark.visible){
     const p=Barge.pickupTarget(s.barge)
     mark.position.set(p.x,.16,p.y);mark.rotation.y=-s.barge.h
    }
   })
  }
  if(l.theme===0){
   for(const f of l.facilities)if(f.type==='crane'){
    mesh('auction',district,f.x,3.05,f.y,-f.h,1,true)
   }
  }
  if(q===2)moorings(l,district)
  if(q<2){
   for(const ship of world.children){
    const o=ship.userData?.berth
    if(!o||o.l>36)continue
    disposeTree(ship);ship.scale.setScalar(1)
    mesh('launch',ship,0,0,0).scale.set(o.w/3.81,Math.min(1.7,o.l/15),o.l/10.78)
   }
  }
  if(q===0)return
  for(const p of paths.slice(0,5*q)){
   const [x,z]=p.point(p.mid-4.76,1.03)
   if(HarborGeometry.containsLand(l,x,z))mesh('gear',district,x,2.92,z,-Math.atan2(p.n,p.c),1,true)
  }
  const {roads}=HarborScenery3D.plan(l,HarborGeometry)
  for(const [x,z] of roads.slice(0,q*2)){
   const car=mesh('tractor',district,x,3.05,z-2)
   activities.push(t=>{
    const a=t*.101+x
    car.position.x=x+36*Math.sin(a);car.rotation.y=Math.cos(a)>0?0:Math.PI
   })
  }
  const used=[]
  for(let i=1;i<l.route.length-1;i++){
   const [a,b]=l.route[i-1],[u,v]=l.route[i]
   const d=Math.atan2(v-b,u-a),x=u+Math.sin(d)*14,z=v-Math.cos(d)*14
   if(HarborGeometry.containsLand(l,x,z)||l.obstacles.some(o=>o.type==='ship'&&Math.hypot(o.x-x,o.y-z)<o.l/2+2)||used.some(([a,b])=>Math.hypot(a-x,b-z)<3))continue
   used.push([x,z])
   const buoy=mesh('buoy',district,x,0,z)
   activities.push(t=>{
    buoy.visible=!home.open
    Ocean.buoy(buoy,x,z)
   })
  }
  if(q===2)for(let i=0;i<6;i++){
   const bird=mesh('gull',district,0,0,0,0,1.12)
   const left=mesh('wing',bird,0,0,0),right=mesh('wing',bird,0,0,0)
   left.scale.x=-1
   activities.push(t=>{
    const a=t*.13+i*4
    bird.position.set(l.spawn.x+Math.cos(a)*46,23+i+1.5*Math.cos(a*2.3),l.spawn.y+Math.sin(a)*46)
    bird.rotation.y=Math.PI-a
    left.rotation.z=-(right.rotation.z=.44*Math.sin(a*38)*Math.max(.07,Math.cos(a*3.7))+.04)
   })
  }
 }
 // Static water contact, drawn in world metres. Canvas channels carry separate masks.
 let shoreLevel
 function shoreMap(l){
  if(l===shoreLevel)return
  shoreLevel=l
  const {shore,extent}=water.material.uniforms
  shore.value?.dispose();shore.value=null;extent.value.set(0,0,0,0)
  if(!l.harbor||!l.bounds)return
  const {minX,maxX,minY,maxY}=l.bounds
  const spanX=maxX-minX+40,spanY=maxY-minY+40
  const k=Math.min(2.25,2048/Math.max(spanX,spanY))
  const c=document.createElement('canvas')
  c.width=Math.ceil(spanX*k);c.height=Math.ceil(spanY*k)
  const g=c.getContext('2d')
  g.fillStyle='#000';g.fillRect(0,0,c.width,c.height)
  g.scale(k,k);g.translate(20-minX,20-minY);g.lineCap='round';g.lineJoin='round'
  g.beginPath()
  for(const [x,z,a,b] of l.shorelines){g.moveTo(x,z);g.lineTo(a,b)}
  for(const [w,r,b] of [[21,13,0],[14,30,0],[9,61,0],[6,115,0],[3,179,30],[1.55,227,194]]){
   g.strokeStyle='rgb('+r+',0,'+b+')';g.lineWidth=w;g.stroke()
  }
  g.globalCompositeOperation='lighter'
  for(const o of l.obstacles)if(o.type==='ship'){
   g.save();g.translate(o.x,o.y);g.rotate(o.h||0)
   for(let j=0;j<5;j++){
    g.beginPath();g.ellipse(0,0,o.w*.51+5-j,o.l*.5+6-j,0,0,Math.PI*2)
    g.fillStyle='rgb(0,'+(13+j*17)+',0)';g.fill()
   }
   g.restore()
  }
  const tex=new T.CanvasTexture(c);tex.flipY=false
  shore.value=tex;extent.value.set(minX-20,minY-20,k/c.width,k/c.height)
 }
 // Every moving vessel leaves a short ribbon through its actual stern positions.
 // Sampling once per 0.32 s keeps wake density independent of frame cadence.
 function wash(district,index,o){
  const tail=33,verts=tail*2
  const geom=new T.BufferGeometry(),points=new Float32Array(verts*3)
  const uvs=new Float32Array(verts*2),alpha=new Float32Array(verts),tris=[]
  for(let k=0;k<verts;k++){
   uvs[2*k]=k%2;uvs[2*k+1]=Math.floor(k/2)/(tail-1)
   if(k>=2)tris.push(k-2,k-1,k)
  }
  geom.setAttribute('position',new T.BufferAttribute(points,3).setUsage(T.DynamicDrawUsage))
  geom.setAttribute('uv',new T.BufferAttribute(uvs,2))
  geom.setAttribute('foam',new T.BufferAttribute(alpha,1).setUsage(T.DynamicDrawUsage))
  geom.setIndex(tris)
  const material=new T.ShaderMaterial({
   side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
   uniforms:{noise:{value:water.material.uniforms.grain.value},phase:{value:0}},
   vertexShader:'attribute float foam;varying vec2 st;varying float strength;void main(){st=uv;strength=foam;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`varying vec2 st;varying float strength;uniform sampler2D noise;uniform float phase;
    void main(){
     vec2 uv=vec2(st.x,st.y-phase);
     float g=texture2D(noise,uv*vec2(.14,.37)).x*.34+texture2D(noise,uv*vec2(.045,.082)).y*.66;
     float x=abs(st.x*2.-1.)+.13*(g-.5);
     float edge=.76*smoothstep(.48,.81,x)+.93*(1.-smoothstep(.07,.59,x));
     float a=(1.-smoothstep(.69,1.,x))*smoothstep(.28,.75,g+.16*edge);
     gl_FragColor=vec4(.81,.95,.96,strength*a*edge*(1.-st.y)*(1.-st.y));
    }`
  })
  const band=new T.Mesh(geom,material);band.frustumCulled=false;district.add(band)
  const track=new Float64Array(tail*5)
  let last=-1,prev=-1,owner,valid=0
  activities.push(t=>{
   band.visible=!home.open&&cameraView!=='map'
   if(!band.visible)return
   const a=Stages.traffic(s,currentStage())[index]
   if(!a){band.visible=false;return}
   if(owner!==a||t<prev||t-prev>1){last=-1;valid=0;owner=a}
   if(prev===t&&valid)return
   prev=t
   if(last<0||t-last>=.32){
    track.copyWithin(5,0,track.length-5);valid=Math.min(tail,valid+1);last=t
   }
   const c=Math.cos(a.h),sn=Math.sin(a.h)
   track[0]=a.x-sn*o.l*.435;track[1]=a.y+c*o.l*.435;track[2]=c;track[3]=sn;track[4]=Math.min(.87,Math.abs(a.cruise||0)*.41)
   for(let i=0;i<valid;i++){
    const j=i*5,r=o.w*.42+(i+(t-last)*3.125)*.126
    const x=track[j],z=track[j+1],h=Ocean.height(x,z)+.089
    for(let side=0;side<2;side++){
     const k=i*2+side,u=(side*2-1)*r
     points[k*3]=x+track[j+2]*u;points[k*3+1]=h;points[k*3+2]=z+track[j+3]*u
     alpha[k]=track[j+4]*Math.min(1,(valid-i-1)*.27)
    }
   }
   material.uniforms.phase.value=t/10
   geom.setDrawRange(0,Math.max(0,6*(valid-1)))
   geom.attributes.position.needsUpdate=geom.attributes.foam.needsUpdate=true
  })
 }
 function install(l,q){
  activities=[]
  city=world;crew=[];lamps=[];beacons=[];previousQuality=q
  const district=new T.Group()
  district.name='Shipyard';world.add(district);city=district
  shoreMap(l)
  if(!l.harbor||!l.shorelines)return
  const paths=walkway(l)
  equipment(l,q,district,paths)
  const occupied=[]
  const vacant=(x,z,r)=>{
   if(occupied.some(o=>Math.hypot(o.x-x,o.z-z)<r+o.r))return false
   for(let i=0;i<12;i++)if(!HarborGeometry.containsLand(l,x+Math.cos(i*Math.PI/6)*r,z+Math.sin(i*Math.PI/6)*r))return false
   return l.facilities.every(f=>Math.hypot(f.x-x,f.y-z)>r+Math.hypot(f.w,f.d)*.48)
  }
  let lights=0,cranes=0,works=0
  for(const p of paths){
   const theta=-Math.atan2(p.n,p.c)
   if(lights<2){
    const [x,z]=p.point(p.mid,10)
    if(vacant(x,z,4)&&occupied.every(o=>o.kind!=='light'||Math.hypot(o.x-x,o.z-z)>175)){
     const beacon=mesh('light',district,x,2.87,z,theta,1,true)
     const flare=new T.Mesh(new T.SphereGeometry(.58,8,6),new T.MeshBasicMaterial({color:0xffdb85}))
     flare.position.set(0,16.88,0);beacon.add(flare);beacons.push(flare)
     occupied.push({x,z,r:5,kind:'light'});lights++
    }
   }
   if(cranes<(q===2?5:2)){
    const [x,z]=p.point(p.mid,20)
    if(vacant(x,z,13)){
     mesh('gantry',district,x,2.97,z,theta-p.side*Math.PI/2,l.district===0?.78:1,true)
     occupied.push({x,z,r:16});cranes++
    }
   }
   if(works<q*3){
    const [x,z]=p.point(p.mid,41)
    if(vacant(x,z,17)){
     mesh('works',district,x,2.88,z,theta,.96,true)
     occupied.push({x,z,r:19});works++
    }
   }
   if(lamps.length<8+q*4){
    const [x,z]=p.point(p.mid,5.7)
    if(vacant(x,z,.6))lamps.push(mesh('lamp',district,x,2.85,z,theta,.89,true))
   }
  }
  for(const [i,o] of l.traffic.entries()){
   if(q>0)wash(district,i,o)
   if(o.trafficKind!=='launch')continue
   const g=trafficModels[i].g
   disposeTree(g);g.scale.setScalar(1);delete g.userData.trim;mesh('launch',g,0,0,0,0,o.l/10.8)
  }
  const routes=paths.slice(0,[4,10,16][q])
  if(!routes.length)return
  // One instance buffer per articulated segment, regardless of pedestrian count.
  const counts={crew:1,arm:2,thigh:2,shin:2}
  const parts={}
  for(const name in counts){
   const group=new T.InstancedMesh(atlas.get(name),hullPaint,counts[name]*routes.length)
   group.instanceMatrix.setUsage(T.DynamicDrawUsage);group.frustumCulled=false;group.castShadow=q>0;group.receiveShadow=true
   district.add(group);parts[name]=group
  }
  crew=routes.map((p,i)=>({p,parts,phase:i*2.31,speed:1.05+.32*Math.sin(i*9),size:.96+.05*Math.cos(i*13)}))
 }
 const joint=new T.Object3D(),leg=new T.Matrix4()
 function walk(t){
  for(let i=0;i<crew.length;i++){
   const {p,parts,phase,speed,size}=crew[i],span=p.len,v=(t*speed+phase*9)%(2*span+2)
   const u=v<span?v:v<span+1?span:v<2*span+1?2*span+1-v:0
   const turn=v<span?0:v<span+1?v-span:v<2*span+1?1:v-2*span
   const a=Math.sin(phase+t*5.35*speed)
   const f=(turn===1||turn===0)?Math.min(1,Math.min(u,span-u)*2):0
   const dx=p.a+p.c*(u-span*.5),dz=p.b+p.n*(u-span*.5)
   transform.position.set(dx,2.85+size*(.866+.023*a*a*f),dz)
   transform.rotation.set(0,Math.atan2(-p.c,-p.n)+Math.PI*turn,0);transform.scale.setScalar(size)
   transform.updateMatrix();parts.crew.setMatrixAt(i,transform.matrix)
   for(let j=0;j<2;j++){
    const side=j?1:-1,k=i*2+j
    joint.position.set(side*.24,.45,0);joint.rotation.set(-a*side*f*.41,0,side*.105)
    joint.updateMatrix();parts.arm.setMatrixAt(k,matrix.multiplyMatrices(transform.matrix,joint.matrix))
    joint.position.set(side*.103,0,0);joint.rotation.set((a*side*.48+.13)*f,0,0)
    joint.updateMatrix();leg.multiplyMatrices(transform.matrix,joint.matrix);parts.thigh.setMatrixAt(k,leg)
    joint.position.set(0,-.405,0);joint.rotation.x=-.06-Math.max(0,side*Math.cos(phase+t*5.35*speed))*.64*f
    joint.updateMatrix();parts.shin.setMatrixAt(k,matrix.multiplyMatrices(leg,joint.matrix))
   }
  }
  if(crew.length)for(const mesh of Object.values(crew[0].parts))mesh.instanceMatrix.needsUpdate=true
 }
 let adaptiveCooldown=0,adaptiveUpStreak=0
 function adaptive(now,q){
  const dt=now-previousStamp;previousStamp=now
  if(!paused&&dt>0&&dt<160&&!TugModel.waiting()&&gameStatus==='playing'){
   frames++;throttle+=dt
   if(frames>=75){
    const ms=throttle/frames
    const cap=window.__gfx?.prefs?(window.__gfx.prefs.battery?30:window.__gfx.prefs.fps):60
    const capMs=1000/Math.max(15,cap)
    if(now>=adaptiveCooldown){
     if(ms>Math.max(28,capMs*1.35)){scale=Math.max(.7,scale-.08);adaptiveCooldown=now+4000;adaptiveUpStreak=0}
     else if(ms<capMs*1.05&&scale<1){
      if(++adaptiveUpStreak>=3){scale=Math.min(1,scale+.04);adaptiveCooldown=now+6000;adaptiveUpStreak=0}
     }else adaptiveUpStreak=0
    }
    throttle=frames=0
   }
  }
  const max=home.open?1.66:[1,1.35,1.8][q]
  const cap=Math.sqrt((home.open?3870000:[900000,1750000,3830000][q])/(innerWidth*innerHeight))
  const sample=window.innerWidth>850&&q===2?1.54:1
  const value=Math.round(Math.min(Math.max(sample,devicePixelRatio||1),max,cap)*scale*100)/100
  if(value!==ratio||renderer.getPixelRatio()!==value){renderer.setPixelRatio(value);ratio=value}
 }
 function update(l){
  const now=performance.now(),q=lastTier

  if(!ready)return
  if(!city||city.parent!==world||previousQuality!==q)install(l,q)
  if(player!==hero)hull(s.vesselType)
  if(home.open)homeTime=now*.001
  const t=home.open?homeTime:s.time
  for(const animate of activities)animate(t)
  if(spin){spin.rotation.y=t*1.28;pennant.rotation.y=1.18+.14*Math.sin(t*3.8);pennant.rotation.x=.15*Math.sin(t*6)}
  if(Math.abs(t-lastTime)>1/32||t===0){walk(t);lastTime=t}
  for(const flare of beacons)flare.visible=(t%3)<.32
  const shade=water.material.uniforms.vessel.value
  shade.set(player.position.x,player.position.z,s.h,home.open?1.22:1)
 }
 return {data,adaptive,update,get sky(){return !!skyReady()},get stats(){return {kit:ready,walkers:crew.length,lights:beacons.length,parts:atlas.size,scale}}}
})()





;// Light, water and the visible harbour share one celestial direction, fixed in world space.
window.Baylight=(()=>{
 const T=THREE, u=water.material.uniforms
 const solar=u.sunDir.value,profile=u.waterLook.value,tone=u.solarTone.value
 const skyCode=`// Equirectangular sunrise panorama, aligned with the directional light.
uniform sampler2D skyTex;
uniform vec3 sunDir,solarTone;
uniform vec4 waterLook;
float twilight(){return 1.-smoothstep(.034,.086,sunDir.y);}
vec3 atmosphere(vec3 d){
 float alt=max(-.05,d.y);
 float angle=atan(d.x,-d.z)-atan(sunDir.x,-sunDir.z);
 float y=.516+(alt-sunDir.y)*(.353+.123*waterLook.y);
 // Hold the lowest visible cloud band above the far horizon as the sun rises.
 y=mix(y,.514+alt*.429,smoothstep(.15,.34,sunDir.y));
 float u=waterLook.x>0.5?.618:.705;
 if(waterLook.x>1.5){
  u=.6;
  y=.501+asin(clamp(alt,-.05,.9999))*.318309886;
  if(waterLook.x>2.5)y=.505+max(alt,.0)*.74;
 }
 vec3 raw=waterLook.x<.1?mix(vec3(.99,.745,.592),vec3(.184,.443,.76),smoothstep(.04,.65,alt)):texture2D(skyTex,vec2(u+angle*.15915494,max(.505,y))).rgb;
 if(any(isnan(raw))||dot(raw,vec3(1.))<.03)raw=vec3(.32,.48,.64);
 float cosSun=max(0.,dot(d,sunDir));
 if(waterLook.x>1.5&&waterLook.x<2.5)raw=pow(raw,vec3(.896,.925,.978));
 vec3 clouds=mix(vec3(dot(raw,vec3(.25,.6,.15))),raw,1.23);
 vec3 horizon=mix(vec3(.682,.744,.809),vec3(.988,.65,.448),pow(cosSun,5.)*.91*waterLook.y);
 vec3 blue=mix(vec3(.018,.153,.329),vec3(.391,.632,.813),pow(1.-max(0.,alt),3.));
 vec3 base=mix(clouds*vec3(.95,.991,1.013),blue,.176+smoothstep(.35,.95,alt)*.5);
 base=mix(horizon,base,smoothstep(-.052,.128,alt));
 base=mix(base,base*vec3(1.04,.789,.673),waterLook.y*pow(cosSun,4.));
 base=mix(base,(base-.43)*1.23+.421,smoothstep(.058,.274,alt));
 base+=solarTone*(.08*pow(cosSun,8.)+.134*pow(cosSun,64.)+.41*pow(cosSun,380.)+1.081*pow(cosSun,2690.));
 base+=vec3(1.,.942,.785)*smoothstep(.999919,.999958,cosSun);
 base=mix(base,vec3(1.,.987,.922),smoothstep(.999918,.999968,cosSun));
 float blueHour=twilight();
 if(blueHour>.002){
  float facing=pow(cosSun,3.);
  float scatter=exp(-max(.0,alt)*12.);
  float peak=pow(cosSun,40.);
  vec3 dusk=mix(vec3(.028,.075,.18),vec3(.145,.29,.485),exp(-max(.0,alt)*3.45));
  dusk+=vec3(.245,.164,.128)*scatter;
  dusk+=vec3(1.,.341,.167)*(facing*scatter*.92+peak*.145);
  dusk*=.49+.86*clamp(dot(clouds,vec3(.35,.53,.12)),.035,1.);
  dusk+=vec3(.98,.382,.163)*pow(cosSun,361.)*.434;
  dusk+=vec3(.19,.09,.034)*smoothstep(.43,.83,raw.r)*scatter;
  base=mix(base,dusk,blueHour);
 }
 return clamp(base,0.,1.);
}

`
 const sky=new T.Mesh(new T.SphereGeometry(1,40,24),new T.ShaderMaterial({
  uniforms:{sunDir:u.sunDir,solarTone:u.solarTone,skyTex:u.skyTex,waterLook:u.waterLook},
  vertexShader:'varying vec3 ray;void main(){ray=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0);gl_Position=p.xyww;}',
  fragmentShader:skyCode+'\nvarying vec3 ray;void main(){gl_FragColor=vec4(atmosphere(normalize(ray)),1.);}',
  depthWrite:false,depthTest:true,toneMapped:false,side:T.BackSide,fog:false
 }))
 sky.name='Bay sky';sky.frustumCulled=false;sky.renderOrder=-40;scene.add(sky)
 const hemi=scene.children.find(o=>o.isHemisphereLight)
 let level,kit,hero,warm=1,ready=false
 const lamps=[],signals=[]
 // Warm work lights follow the wheelhouse. Deck hardware and rigging receive
 // real point-light shading. Keep the light count stable across day changes.
 const deckWash=[new T.PointLight(0xffb860,0,13,2),new T.PointLight(0xfde6bc,0,10,2)]
 scene.add(...deckWash)
 const keyFill=scene.children.find(o=>o.isDirectionalLight&&o!==sun)
 const blueShift=new T.Color(0x5a78a7)
 function planarSlope(){
  // Sum a periodic directional wave spectrum. Encode exact surface derivatives.
  const n=256,pixels=new Float32Array(n*n*2),buf=new Uint8Array(n*n*4),tau=2*Math.PI
  let state=46321
  const rand=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
  const sine=new Float32Array(n)
  for(let k=0;k<n;k++)sine[k]=Math.sin(k*tau/n)
  for(let j=0;j<155;j++){
   const r=4+Math.pow(rand(),1.7)*82
   const angle=(rand()+rand()+rand()-1.5)*1.05
   const x=Math.round(Math.cos(angle)*r),y=Math.round(Math.sin(angle)*r)
   const amp=(.5+rand())/Math.pow(r,.35)
   const dx=amp*x/r,dy=amp*y/r,phase=Math.floor(rand()*n)
   for(let v=0,i=0;v<n;v++){
    let h=phase+y*v
    for(let u=0;u<n;u++,i+=2,h+=x){const s=sine[h&255];pixels[i]+=dx*s;pixels[i+1]+=dy*s}
   }
  }
  let sum=0
  for(const y of pixels)sum+=y*y
  const scale=56/Math.sqrt(sum/(2*n*n))
  for(let k=0;k<n*n;k++){
   buf[4*k]=Math.min(255,Math.max(0,128+scale*pixels[2*k]))
   buf[4*k+1]=Math.min(255,Math.max(0,128+scale*pixels[2*k+1]))
   buf[4*k+3]=255
  }
  const tex=new T.DataTexture(buf,n,n)
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter
  tex.generateMipmaps=true;tex.needsUpdate=true
  return tex
 }
 u.creases.value=planarSlope()
 function skyUsable(image){
  try{
   const c=document.createElement('canvas');c.width=32;c.height=16
   const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(image,0,0,32,16)
   const d=g.getImageData(0,0,32,16).data;let sum=0
   for(let i=0;i<d.length;i+=4)sum+=d[i]+d[i+1]+d[i+2]
   return sum/(d.length/4*3)>24
  }catch{return true}
 }
 async function panorama(){
  let photo
  try{
   if(typeof createImageBitmap!=='function')throw Error('bitmap')
   const res=await fetch('material/sunrise.jpg',{cache:'force-cache'})
   if(!res.ok)throw Error('sky')
   const width=TugModel.quality()<1?2048:4096
   const bitmap=await createImageBitmap(await res.blob(),{resizeWidth:width,resizeHeight:width/2,resizeQuality:'high',imageOrientation:'flipY'})
   if(!skyUsable(bitmap)){bitmap.close?.();throw Error('sky-dark')}
   photo=new T.Texture(bitmap);photo.flipY=false;profile.x=1
  }catch{
   photo=await new T.TextureLoader().loadAsync('dawn.jpg');profile.x=.25
  }
  photo.wrapS=T.RepeatWrapping;photo.needsUpdate=true;u.skyTex.value=photo
  // Prefilter a small diffuse/specular probe, kept separate from the full panorama.
  const env=document.createElement('canvas');env.width=768;env.height=384
  const g=env.getContext('2d')
  if(!photo.flipY){g.translate(0,384);g.scale(1,-1)}
  g.drawImage(photo.image,0,0,768,384)
  const hdr=new T.CanvasTexture(env);hdr.colorSpace=T.SRGBColorSpace
  hdr.mapping=T.EquirectangularReflectionMapping;scene.environment=hdr;ready=true
 }
 const data=panorama().catch(e=>console.warn('Panorama',e))
 const paint={}
 let weatherSky=null,season=1,desired=1,progress=false,primary=1,mapsLoaded=false,failedMode=0
 function useSky(texture,mode){
  const old=u.skyTex.value
  u.skyTex.value=texture
  profile.x=mode===1?primary:mode
  season=mode
  if(old!==texture&&old!==weatherSky){old.dispose();old.image?.close?.()}
 }
 function changeSky(mode){
  if(!ready)return
  if(!weatherSky){weatherSky=u.skyTex.value;primary=profile.x}
  if(mode!==desired)failedMode=0
  desired=mode
  if(mode===season)return
  if(mode===1){useSky(weatherSky,1);return}
  if(progress||mode===failedMode)return
  progress=true
  const path=mode===2?'open-sky':'west'
  fetch('material/'+path+'.jpg',{cache:'force-cache'}).then(r=>{if(!r.ok)throw Error('sky '+r.status);return r.blob()}).then(b=>createImageBitmap(b,{resizeWidth:2048,resizeHeight:1024,resizeQuality:'high',imageOrientation:'flipY'})).then(image=>{
   if(mode!==desired){image.close();return}
   if(!skyUsable(image)){image.close();throw Error('sky-dark')}
   const tex=new T.Texture(image)
   tex.flipY=false;tex.wrapS=T.RepeatWrapping;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true
   useSky(tex,mode)
  }).catch(()=>{
   if(mode!==desired)return
   failedMode=mode
   useSky(weatherSky,1)
  }).finally(()=>{progress=false})
 }
 // Keep the added survey maps off the low-memory presets.
 function surfaces(){
  if(mapsLoaded||lastTier<2)return
  mapsLoaded=true
  for(const n of ['oxidized','steel-n','steel-r','quarry','quarry-n','quarry-h','asphalt','asphalt-n']){
   const tex=new T.TextureLoader().load('material/'+n+'.jpg')
   tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());paint[n]=tex
  }
 }
 for(const n of ['apron','apron-normal','quay']){
  const t=new T.TextureLoader().load('material/'+n+'.jpg')
  t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  paint[n]=t
 }
 function concrete(mat){
  const prior=mat.onBeforeCompile
  mat.customProgramCacheKey=()=>'apron-02'
  mat.onBeforeCompile=(sh,renderer)=>{
   prior(sh,renderer)
   sh.uniforms.apron={value:paint.apron};sh.uniforms.wall={value:paint.quay}
   sh.uniforms.slabs={value:paint['apron-normal']}
   sh.uniforms.roadTex={value:paint.asphalt||paint.apron};sh.uniforms.tar={value:paint['asphalt-n']||paint['apron-normal']}
   sh.fragmentShader='uniform sampler2D apron,wall,slabs,roadTex,tar;\n'+sh.fragmentShader
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     vec3 tex=texture2D(apron,wharf.xz*.085).rgb;
     vec3 wide=texture2D(apron,wharf.zx*vec2(.022,-.027)).rgb;
     float isWall=1.-smoothstep(2.9,2.98,wharf.y);
     vec3 face=texture2D(wall,vec2(.23*(wharf.x+wharf.z),wharf.y*.23)).rgb;
     vec2 wetUV=vec2(wharf.x*.203+wharf.z*.084,wharf.z*.199-wharf.x*.079);
     vec3 worn=texture2D(roadTex,wetUV).rgb;
     vec3 cement=mix(tex*.85+wide*.41+.69*worn,face*1.72,isWall);
     diffuseColor.rgb*=pow(max(cement,vec3(.021)),vec3(2.));
     diffuseColor.rgb*=mix(vec3(.19,.4,.33),vec3(1.),smoothstep(.06,.58,wharf.y+face.r*.25));
     float poolShape=wide.g*.66+tex.r*.29+.09*texture2D(apron,wharf.zx*.047).b;
     float wet=smoothstep(.282,.42,poolShape+.125*worn.r);
     wet=mix(.23+.76*wet,.9*(1.-smoothstep(.12,2.15,wharf.y)),isWall);
     roughnessFactor=mix(clamp(.56+wide.r*.36,.58,.9),.125+.176*tex.g,wet);
     diffuseColor.rgb*=mix(vec3(.78,.792,.805),vec3(.28,.331,.372),wet);
     float joint=1.-smoothstep(.003,.017,min(seam.x,seam.y));
     diffuseColor.rgb*=1.-.34*joint;`)
    .replace('#include <opaque_fragment>',`
     outgoingLight=mix(outgoingLight,outgoingLight/(1.+.48*outgoingLight),.52*(1.-isWall)*(1.-wet));
     #include <opaque_fragment>`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
     vec2 gr=texture2D(slabs,wharf.xz*.085).rg-.5;
     gr+=.387*(texture2D(tar,wetUV).rg-.5);
     if(isWall<.5)normal=normalize(normal+mat3(viewMatrix)*vec3(gr.x,0.,gr.y)*(.89-.81*wet));`)
  }
 }
 // Jet sheets. The stack and spray simulations share only their clock.
 const mist=(()=>{
  let seed=97831
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const clock={value:0}
  // FUNNEL45
  // Fixed-capacity world-space exhaust. Only births touch the CPU buffers.
  // Gas carries the vessel's velocity at release, then entrains the wind.
  const exhaust=(()=>{
   const cap=384,geometry=new T.BufferGeometry()
   function channel(name,size){
    const a=new T.BufferAttribute(new Float32Array(cap*size),size)
    a.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute(name,a)
    return a
   }
   const origins=channel('position',3),birth=channel('birth',4),drift=channel('drift',4)
   const mat=new T.ShaderMaterial({
    uniforms:{t:clock,sun:u.sunDir,solar:u.solarTone,pix:{value:1},grain:u.grain},
    depthTest:true,depthWrite:false,transparent:true,
    vertexShader:`
     attribute vec4 birth,drift;
     uniform float pix,t;
     uniform vec3 sun,solar;
     varying vec4 soot;
     varying vec3 curl;
     void main(){
      float age=t-birth.x,load=birth.z,id=birth.w;
      float life=2.18+.85*load+.38*id;
      if(age<0.||age>=life||birth.y<=0.){
       gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;
      }
      float f=age/life;
      // Terminal velocity in the wind after an exponential exchange of
      // momentum with the surrounding air. Hot exhaust decelerates rapidly.
      float tau=.18+.11*id;
      float inertia=tau*(1.-exp(-age/tau));
      vec3 p=position;
      p.xz+=drift.xy*inertia+drift.zw*(age-inertia);
      p.y+=(1.28+load*.96+.37*id)*age+(.34+load*.54)*(1.-exp(-4.05*age));
      // Coherent vortices alternate along the plume. A separate seed gives
      // individual wisps a little lateral diffusion out of the hot core.
      float a=birth.x*5.47+position.x*.71+position.z*.38+age*1.94;
      float b=birth.x*2.7+position.z*.38+age*1.62;
      float pulse=.78+.31*sin(a)+.23*cos(b*1.73);
      p+=age*vec3(.345*sin(a)+.28*sin(17.*id),.227*cos(a-b),.32*cos(b)+.31*cos(id*16.));
      vec4 eye=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*eye;
      float size=(birth.y+age*(1.37+.64*load)+.23*f*f)*(.72+.26*pulse+.5*id);
      gl_PointSize=clamp(size*pix*projectionMatrix[1][1]/max(.1,-eye.z),1.2,154.);
      float scatter=pow(max(0.,dot(normalize(p-cameraPosition),sun)),5.);
      vec3 haze=vec3(.25,.28,.32)*(.99-.51*load+.45*f)+solar*(.024+.129*scatter+.033*f);
      float density=(.127+.183*load)*(.91+.35*id)*(.81+.27*pulse);
      density*=smoothstep(0.,.046,age)*(1.-smoothstep(.027,1.,f))*(1.-.41*f);
      density*=smoothstep(.9,3.7,-eye.z)*(1.-smoothstep(135.,231.,-eye.z));
      soot=vec4(haze,density);
      curl=vec3(position.x*.45+birth.x*1.2+age*.43,position.z*.4+age*.66-birth.x*.97,a*.27);
     }`,
    fragmentShader:`
     uniform sampler2D grain;
     varying vec4 soot;
     varying vec3 curl;
     void main(){
      vec2 v=gl_PointCoord*2.-1.;
      float d=dot(v,v);
      if(d>=1.)discard;
      float c=cos(curl.z),s=sin(curl.z);
      vec2 q=mat2(c,s,-s,c)*v;
      vec3 vort=texture2D(grain,(curl.xy+q*1.72)/256.).rgb-.5;
      float cloud=texture2D(grain,(curl.xy*1.9+q*4.61+vort.xy*1.7)/256.).r-.5;
      float micro=texture2D(grain,(curl.xy*4.65+q*10.22+vort.xy*3.72)/256.).r-.5;
      float density=clamp(.69-d+vort.z*.813+cloud*.47+micro*.19,.0,1.);
      float alpha=(1.-smoothstep(.29,1.,d))*density;
      gl_FragColor=vec4(soot.rgb*(1.22-.34*density)+cloud*.035+.019*micro,soot.a*alpha);
     }`
   })
   const plume=new T.Points(geometry,mat)
   plume.name='Diesel exhaust';plume.renderOrder=3;plume.frustumCulled=false
   plume.visible=false;scene.add(plume)
   const stacks={
    asd:[[-2.33,7.89,2.87,.46],[2.33,7.89,2.87,.46]],
    singleAsd:[[0,8.08,4.22,.59]],twin:[[0,6.07,2.05,.75]],single:[[0,10.89,1.75,1.03]]
   }
   const source=()=>({origin:new T.Vector3(),time:-1,next:-1,load:0,ignition:-10})
   const main=[source(),source()],fleet=new WeakMap(),origin=new T.Vector3()
   let last=-1,cursor=0,count=0,end=-1,owner,boat,epoch=0,dirty=false
   function emit(e,body,x,y,z,bore,p,wx,wz,ai){
    const t=clock.value,span=t-e.time
    origin.set(x,y,z).applyQuaternion(body.quaternion).add(body.position)
    if(e.epoch!==epoch||span>.31||span<0||origin.distanceToSquared(e.origin)>49){
     e.epoch=epoch;e.origin.copy(origin);e.next=t;e.load=p;e.ignition=t
    }
    const dt=Math.max(.001,span)
    const vx=(origin.x-e.origin.x)/dt,vz=(origin.z-e.origin.z)/dt
    const enabled=ai?Math.hypot(vx,vz)>.18:p>=0
    if(!enabled){
     e.next=t;e.ignition=t;e.load=0
    }else{
     const boost=ai?0:Math.min(.34,Math.max(0,p-e.load)*.55+.23*Math.max(0,1-(t-e.ignition)*1.83))
     const load=Math.min(1.16,p+boost)
     e.load+=(p-e.load)*Math.min(1,dt*3.4)
     const spacing=ai?.174:(lastTier===2?.055:lastTier===1?.084:.142)/(1.+.6*load)
     e.next=Math.max(e.next,t-.12)
     while(e.next<=t){
      const k=Math.max(0,1-(t-e.next)/dt),r=rand(),i=cursor
      origins.setXYZ(i,e.origin.x+(origin.x-e.origin.x)*k,e.origin.y+(origin.y-e.origin.y)*k,e.origin.z+(origin.z-e.origin.z)*k)
      birth.setXYZW(i,e.next,bore,load,r)
      drift.setXYZW(i,vx,vz,wx,wz)
      cursor=(cursor+1)%cap;count=Math.min(cap,count+1)
      dirty=true;end=t+3.58;e.next+=spacing
     }
    }
    e.time=t;e.origin.copy(origin)
   }
   return atHome=>{
    const t=clock.value
    if(atHome||s!==owner||player!==boat||last>t||t-last>.36){
     epoch++;cursor=count=0;end=-1;owner=s;boat=player
    }
    const visible=!atHome&&activeCamera===camera
    plume.visible=visible&&end>t
    if(atHome||last===t){last=t;return}
    last=t;dirty=false
    const angle=weather.direction*Math.PI/180,wind=weather.speed*.514444
    const wx=-Math.sin(angle)*wind,wz=Math.cos(angle)*wind
    const pipes=stacks[s.vesselType]||stacks.asd
    for(let i=0;i<pipes.length;i++){
     const d=pipes[i],shared=s.vesselType==='twin'
     const on=s.eng[i]||(shared&&s.eng[1])
     const load=shared?Math.max(Math.abs(s.power[0]),Math.abs(s.power[1])):Math.abs(s.power[i])
     emit(main[i],player,d[0],d[1],d[2],d[3],on?load:-1,wx,wz,false)
    }
    if(lastTier>0)for(const item of trafficModels){
     const body=item.g,vent=body.userData.vent
     if(!body.visible||!vent||camera.position.distanceToSquared(body.position)>22500)continue
     let e=fleet.get(body)
     if(!e){e=source();fleet.set(body,e)}
     const hull=body.children[0],launch=hull?.name==='launch'
     if(launch){
      // Inboard launches exhaust at the transom near the waterline.
      const scale=hull.scale.y
      emit(e,body,0,.45*scale,5.09*scale,.27,.07,wx,wz,true)
     }else{
      emit(e,body,vent[0]*body.scale.x,vent[1]*body.scale.y,vent[2]*body.scale.z,.67,.26,wx,wz,true)
     }
    }
    if(dirty){
     origins.needsUpdate=birth.needsUpdate=drift.needsUpdate=true
     geometry.setDrawRange(0,count)
    }
    mat.uniforms.pix.value=renderer.domElement.height*.5
    plume.visible=visible&&end>t
   }
  })()
  // Surface sections measured on the supplied GLBs at y=-.60, 0, +.65 m.
  // Each end has eleven samples plus an inboard fade station. The three
  // columns give distance from midships, half breadth and local hull flare.
  // Fair across tyre, hawse and rudder cut-outs rather than emitting there.
  const sections={
   asd:[
    [11.58,.39,1.35, 11.3,.94,1.16, 11,1.46,.91, 10.5,2.09,.72,
     10,2.5,.61, 9.5,2.79,.55, 9,3.02,.52, 8,3.40,.46,
     7,3.71,.44, 6,3.94,.44, 5,4.14,.43, 4,4.28,.42],
    [12.96,.87,1.3, 12.77,2.04,1.24, 12.5,2.64,1., 12,3.06,.82,
     11.5,3.25,.76, 11,3.4,.72, 10.5,3.52,.69, 10,3.61,.65,
     9,3.77,.6, 8,3.92,.54, 7,4.04,.52, 6,4.16,.5]],
   singleAsd:[
    [13.29,.36,1.24, 13,.92,1.12, 12.5,1.5,1.03, 12,1.92,.89,
     11.5,2.21,.84, 11,2.45,.78, 10.5,2.66,.7, 10,2.85,.66,
     9,3.2,.56, 8,3.49,.5, 7,3.74,.45, 5,4.09,.45],
    [13.84,1.85,.88, 13.64,3.02,.71, 13.5,3.41,.67, 13,3.58,.61,
     12.5,3.65,.58, 12,3.72,.53, 11.5,3.78,.54, 11,3.83,.54,
     10,3.93,.56, 9,4.03,.55, 8,4.11,.53, 6,4.25,.47]],
   single:[
    [11.62,.18,1.02, 11.3,.52,1., 11,.92,.93, 10.5,1.49,.63,
     10,1.93,.58, 9.5,2.31,.54, 9,2.64,.52, 8,3.15,.55,
     7,3.5,.55, 6,3.76,.52, 5,3.93,.5, 4,4.05,.49],
    [13.19,.85,1.46, 13,1.94,1.35, 12.5,2.48,1.17, 12,2.67,1.02,
     11.5,2.8,.95, 11,2.92,.88, 10.5,3.03,.85, 10,3.13,.8,
     9,3.29,.79, 8,3.42,.75, 7,3.54,.66, 6,3.65,.6]],
   twin:[
    [12.78,.12,.27, 12.5,.28,.27, 12,.64,.32, 11.5,.97,.35,
     11,1.3,.37, 10.5,1.58,.38, 10,1.85,.38, 9,2.34,.4,
     8,2.71,.42, 7,2.98,.44, 6,3.23,.48, 4,3.69,.5],
    [13.13,.7,1.03, 13,1.95,.93, 12.5,2.54,.82, 12,2.81,.73,
     11.5,2.97,.71, 11,3.09,.69, 10.5,3.18,.66, 10,3.26,.64,
     9,3.4,.61, 8,3.53,.58, 7,3.67,.55, 6,3.78,.53]]
  }
  // A 32-frame circular record stores position, launch velocity and wind in
  // world coordinates. One extra row holds the live contact at the current
  // sub-frame. Both the breaking lip and its spray sample this same record.
  const samples=12,rows=32,hz=30,stride=samples*4*12
  const record=new Float32Array(stride*(rows+1)),previous=new Float32Array(stride)
  const live=record.subarray(stride*rows)
  const log=new T.DataTexture(record,stride/4,rows+1,T.RGBAFormat,T.FloatType)
  log.magFilter=log.minFilter=T.NearestFilter;log.generateMipmaps=false
  const local=new T.Vector3(),normal=new T.Vector3()
  let owner,last=-1,end=-1,lastX=0,lastZ=0,ship
  const bound=(v,a,b)=>Math.max(a,Math.min(v,b))
  function contact(t,dt,reset){
   const hull=sections[s.vesselType]||sections.asd
   const sea=window.Ocean,hydro=window.Hydro
   const cvx=s.current?.vx||0,cvz=s.current?.vy||0
   const vx=s.vx-cvx,vz=s.vy-cvz
   const a=weather.direction*Math.PI/180,wind=weather.speed*.514444
   const wx=-Math.sin(a)*wind,wz=Math.cos(a)*wind
   const sx=Math.cos(s.h),sz=Math.sin(s.h)
   const rate=1-Math.exp(-dt*24)
   let peak=0
   for(let group=0;group<4;group++){
    const side=group%2?1:-1,fore=group<2,tab=hull[fore?0:1],dir=fore?-1:1
    const forward=Math.max(0,-profile.z*dir)
    for(let i=0;i<samples;i++){
     const k=i*3,n=(group*samples+i)*12
     const z=dir*tab[k],beam=tab[k+1],flare=tab[k+2]
     const left=Math.max(0,k-3),right=Math.min(tab.length-3,k+3)
     const slope=(tab[right+1]-tab[left+1])/(tab[left]-tab[right])
     normal.set(side,0,dir*slope).applyQuaternion(player.quaternion)
     const f=1/Math.hypot(normal.x,normal.z),nx=normal.x*f,nz=normal.z*f
     local.set(side*beam,0,z).applyQuaternion(player.quaternion)
     const x=player.position.x+local.x,y=player.position.z+local.z
     const level=sea.height(x,y)
     const depth=level-player.position.y-local.y
     // Intersect the inclined topsides with the water. Include the pressure
     // ridge, but keep the velocity estimate independent of its own splash.
     const lift=hydro?.level(x,y)||0
     const flareX=bound((depth+lift)*flare,-.9,.92)
     local.set(side*Math.max(.06,beam+flareX),depth+lift,z).applyQuaternion(player.quaternion)
     const closing=reset?0:bound((depth-previous[n+11])/dt,-2.2,2.2)
     const entry=reset?0:bound(previous[n+10]+rate*(closing-previous[n+10]),-2,2)
     const through=Math.max(0,(vx-s.w*local.z)*nx+(vz+s.w*local.x)*nz)
     const slam=fore?bound((sea.slam||0)*(.55+.54*depth),0,1):0
     // A falling shoulder sheds short, dense breakers. Use the rate of
     // immersion and the relative flow at *this* station (including yaw),
     // so the two shoulders can release at different times in a turn.
     const impact=bound((through+.06*forward-.27)*.46,0,1)
     const wake=bound((forward+.63*through-.46)*.27,0,1)
     const striking=bound(entry*.64+slam*1.15,0,1.8)*wake
     const head=bound(lift*1.36+depth*.48+entry*.18,-.7,.54)
     const energy=impact*wake*bound(.89+head,.145,1.21)*bound(1.23-i*.084,.08,1)
     // Retain the normal impulse at the stem, turn the excess sideways.
     // The water is swept aft in ship space, even at the blunt transom.
     const speed=bound(through*.94+.11*striking,0,6.25)
     const spill=side*bound(.28*forward+.18*through+.375*striking,0,2.56)
     const vertical=bound(.412*through+.174*forward+.25*impact+1.16*striking+.36*head,0,4.12)
     live[n]=player.position.x+local.x+nx*.055
     live[n+1]=level+lift-.012
     live[n+2]=player.position.z+local.z+nz*.055
     live[n+3]=energy
     live[n+4]=cvx+nx*speed+sx*spill
     live[n+5]=vertical
     live[n+6]=cvz+nz*speed+sz*spill
     live[n+7]=striking
     live[n+8]=wx;live[n+9]=wz;live[n+10]=entry;live[n+11]=depth
     peak=Math.max(peak,energy)
    }
   }
   if(reset){
    // Never stretch a strip from an old berth after a reset or teleport.
    for(let r=0;r<rows;r++){
     record.set(live,r*stride)
     for(let i=3;i<stride;i+=12)record[r*stride+i]=0
    }
    end=-1
   }else{
    for(let tick=Math.floor(last*hz)+1;tick<=Math.floor(t*hz);tick++){
     const f=bound((tick/hz-last)/dt,0,1),offset=(tick%rows)*stride
     for(let j=0;j<stride;j++)record[offset+j]=previous[j]+f*(live[j]-previous[j])
    }
   }
   previous.set(live)
   if(peak>.003)end=t+1.01
   log.needsUpdate=true
  }
  const uniforms={
   launchLog:{value:log},grain:u.grain,sun:u.sunDir,solar:u.solarTone,t:clock,
   foamMap:{value:null},relief:{value:null},
   ridgeMap:{value:null},currentMap:{value:null},ridgeCentre:{value:new T.Vector2()},
   gridCentre:{value:new T.Vector2()},hasRidge:{value:0},
   pix:{value:0},bridge:{value:0},vessel:{value:new T.Vector3()}
  }
  const jets=`
   uniform sampler2D launchLog;
   uniform sampler2D ridgeMap,currentMap;
   uniform vec2 ridgeCentre,gridCentre;
   uniform float hasRidge;
   uniform float t,pix,bridge;
   uniform vec3 sun,solar,vessel;
   float rnd(float a){return fract(sin(a)*4375.312);}
   // The launch record already includes Rust's free surface. Resolve only
   // the additional crest in the finer displacement pass, releasing the
   // spray into free flight as it drifts off the ridge. No CPU readback.
   float lipHeight(vec2 q,float life){
    if(hasRidge<.5||life>.96)return 0.;
    float high=(texture2D(ridgeMap,(q-ridgeCentre)/160.+.5).b-.5)/.45;
    float low=texture2D(currentMap,(q-gridCentre+.5)/88.+.5).r;
    return clamp(high-low,0.,.68)*(1.-smoothstep(.45,.96,life));
   }
   vec4 readRecord(float station,float channel,float row){
    return texture2D(launchLog,vec2((station*3.+channel+.5)/144.,(row+.5)/33.));
   }
   vec4 blendRecord(vec2 stations,float channel,vec2 row,float f,float mixX){
    vec4 a=mix(readRecord(stations.x,channel,row.x),readRecord(stations.y,channel,row.x),mixX);
    vec4 b=mix(readRecord(stations.x,channel,row.y),readRecord(stations.y,channel,row.y),mixX);
    return mix(a,b,f);
   }
   void parcel(float group,float x,float age,out vec4 where,out vec4 velocity,out vec2 air){
    float stamp=max(0.,(t-age)*30.);
    vec2 rows=mod(vec2(floor(stamp),floor(stamp)+1.),32.);
    float wt=fract(stamp);
    if(floor(stamp)>=floor(t*30.)){
     rows.y=32.;wt=age<=.0001?1.:min(1.,wt/max(.0001,fract(t*30.)));
    }
    float slot=clamp(x*11.,0.,10.9999);
    vec2 cells=vec2(group*12.+floor(slot))+vec2(0.,1.);
    where=blendRecord(cells,0.,rows,wt,fract(slot));
    velocity=blendRecord(cells,1.,rows,wt,fract(slot));
    air=blendRecord(cells,2.,rows,wt,fract(slot)).xy;
   }
   // Keep the crew space dry even in an abrupt turn. Camera occlusion is
   // separate from the screen-space lens effects on the wheelhouse glass.
   float visibility(vec3 p,vec4 eye){
    vec2 q=p.xz-vessel.xy;
    vec2 axis=vec2(cos(vessel.z),sin(vessel.z));
    vec2 local=abs(vec2(dot(q,axis),dot(q,vec2(-axis.y,axis.x))));
    float clearance=max(local.x-3.75,local.y-5.25);
    return smoothstep(-.18,.28,clearance)*smoothstep(.5+bridge*3.4,1.6+bridge*3.8,-eye.z);
   }
  `
  const crestGeometry=new T.BufferGeometry()
  const grid=[],index=[],across=44,out=22
  for(let group=0;group<4;group++){
   const base=grid.length/3
   for(let i=0;i<=out;i++)for(let j=0;j<=across;j++){
    grid.push(group,j/across,i/out)
    if(i===out||j===across)continue
    const k=base+i*(across+1)+j,l=k+across+1
    index.push(k,k+1,l,k+1,l+1,l)
   }
  }
  crestGeometry.setAttribute('position',new T.Float32BufferAttribute(grid,3))
  crestGeometry.setIndex(index)
  const crestPaint=new T.ShaderMaterial({
   uniforms,side:T.DoubleSide,transparent:true,forceSinglePass:true,depthWrite:false,
   vertexShader:jets+`
    varying vec3 spot;
    varying vec4 flow;
    varying vec2 noiseAt;
    void main(){
     float age=position.z*.76,x=position.y;
     vec4 launch,v;vec2 wind;
     parcel(position.x,x,age,launch,v,wind);
     // The phase travels with the launch, preserving the lobe shape in
     // flight even as the tug yaws away from an earlier surge.
     float birth=t-age;
     float phase=position.x*4.37-birth*6.35+x*22.6;
     float rib=sin(phase+1.25*sin(phase*.27+x*7.9));
     float ripple=sin(phase*1.86+x*5.43-birth*1.48);
     float shred=sin(phase*2.42+x*16.1+rib);
     float up=v.y*(.984+.119*rib+.078*ripple+.047*shred);
     float life=4.905*age/max(.08,up);
     vec3 p=launch.xyz;
     p.xz+=v.xz*age*(.97+.094*rib+.046*ripple+.035*shred)+(wind-v.xz)*(.061*age*age);
     p.y+=age*(up-4.905*age)+lipHeight(p.xz,life);
     vec4 eye=modelViewMatrix*vec4(p,1.);
     float weight=smoothstep(.0,.079,x)*(1.-smoothstep(.54,.91,x));
     flow=vec4(life,launch.w*weight*visibility(p,eye),v.w,.54*rib+.28*ripple+.18*shred);
     spot=p;
     noiseAt=vec2(x*8.3+.081*ripple+.16*rib,-birth*2.72+position.x*7.34+.15*shred);
     gl_Position=projectionMatrix*eye;
    }`,
   fragmentShader:`
    varying vec3 spot;
    varying vec4 flow;
    varying vec2 noiseAt;
    uniform vec3 sun,solar;
    uniform sampler2D grain,foamMap,relief;
    void main(){
     vec3 face=cross(dFdx(spot),dFdy(spot));
     if(flow.y<.004||flow.x>1.04)discard;
     // The same two scans used for surface froth. Larger translucent
     // pockets appear at the base, perforated white tips near the crest.
     vec3 a=texture2D(grain,noiseAt*2.07/256.).rgb-.5;
     vec3 b=texture2D(grain,(noiseAt*7.35+1.37*a.gb)/256.).rgb-.5;
     vec2 uv=noiseAt+.14*a.gb+.046*b.rb;
     float pore=texture2D(foamMap,uv*.169).r;
     float glint=texture2D(relief,(uv.yx+.038*a.br)*.28).r;
     float clump=.39*a.r+.34*b.b+.22*flow.w+.68*(pore-.19);
     float age=flow.x;
     float ridge=smoothstep(.09,.47,age+.23*clump);
     float cover=(1.-smoothstep(.64,1.03,age))*smoothstep(.0,.16,age);
     float torn=smoothstep(-.24,.24,.17+clump+.15*flow.z-.52*age*age);
     float lace=smoothstep(.02,.49,glint+.47*clump+.25*pore);
     vec3 n=face*inversesqrt(max(1.e-16,dot(face,face)));
     n=normalize(n+.32*a+.39*b+vec3(glint,-pore,pore-glint)*.34);
     vec3 eye=normalize(cameraPosition-spot);
     float rim=pow(1.-clamp(abs(dot(n,eye)),0.,1.),3.);
     float forward=pow(max(0.,-dot(eye,sun)),5.);
     float key=.23+.6*abs(dot(n,sun));
     float shine=pow(max(0.,dot(reflect(-eye,n),sun)),36.);
     vec3 water=mix(vec3(.077,.274,.312),vec3(.38,.644,.66),.52+.27*rim+.32*clump);
     vec3 foam=vec3(.62,.775,.899)+solar*(.091+.179*key+.104*forward);
     vec3 color=mix(water,foam,clamp(.12+.41*ridge+.42*lace+.37*clump+.12*rim,.0,1.));
     color+=solar*(.26*shine+.09*forward+.048*key);
     color*=mix(vec3(.385,.54,.727),vec3(1.),smoothstep(.012,.13,sun.y));
     float alpha=cover*flow.y*(.225+.164*rim+.4*lace+.17*ridge)*(.16+.84*torn);
     gl_FragColor=vec4(color,min(.76,alpha));
    }`
  })
  const sheet=new T.Mesh(crestGeometry,crestPaint)
  sheet.frustumCulled=false;sheet.name='Bow wave';sheet.renderOrder=2;scene.add(sheet)
  // Detached foam tatters and beads. The camera sees short wet streaks
  // aligned to their projected velocity. Coverage drops below one pixel.
  const sprayGeo=new T.BufferGeometry(),drips=[]
  let noise=3502
  const next=()=>((noise=(Math.imul(noise,1664525)+1013904223)>>>0)/4294967296)
  for(let i=0;i<9500;i++)drips.push(i%4,next(),next())
  sprayGeo.setAttribute('position',new T.Float32BufferAttribute(drips,3))
  const sprayPaint=new T.ShaderMaterial({
   uniforms,transparent:true,depthWrite:false,
   vertexShader:jets+`
    varying vec4 spray;
    varying vec4 tuft;
    varying vec2 axis;
    void main(){
     float cycle=t*1.158+position.z,age=fract(cycle)/1.158;
     float seed=position.y*812.+floor(cycle)*14.31;
     float r=rnd(seed),q=rnd(seed+1.58),x=.025+.83*q*(.68+.32*q);
     float fleck=step(.736,r),j=rnd(seed+43.1);
     vec4 launch,v;vec2 wind;
     parcel(position.x,x,age,launch,v,wind);
     float phase=position.x*4.37-(t-age)*6.35+x*22.6;
     float rib=sin(phase+1.25*sin(phase*.27+x*7.9));
     float charge=clamp(.75+.44*rib+.26*v.w,.26,1.32);
     float vertical=min(4.74,v.y*(.86+.61*j+.14*rib-.099*fleck)+.22*v.w*j);
     float drag=.086+.13*j+.117*(1.-fleck);
     vec2 spread=vec2(rnd(seed+.83)-.5,rnd(seed+.41)-.5);
     vec3 vel=v.xyz;
     vel.xz=v.xz*(.78+.55*rnd(seed+2.)+.09*rib)+spread*(.95+.68*v.w);
     vel.y=vertical;
     vec3 accel=vec3(0.,-4.905,0.);
     accel.xz=(wind-vel.xz)*drag;
     vec3 p=launch.xyz+(vel+accel*age)*age;
     float life=4.905*age/max(.08,vertical);
     if(life>=1.03||launch.w<.003){
      gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;
     }
     p.y+=lipHeight(p.xz,life);
     vec4 eye=modelViewMatrix*vec4(p,1.);
     float fade=smoothstep(.12,.39,life)*(1.-smoothstep(.76,1.03,life));
     fade*=1.-smoothstep(.74,.862,age);
     float weight=launch.w*charge*fade*visibility(p,eye)*smoothstep(.01,.089,x);
     if(weight<.004){
      gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;
     }
     float proj=pix*projectionMatrix[1][1]/max(.5,-eye.z);
     float diam=mix(.009+.031*j*j,.055+.095*j+.096*age,fleck);
     float size=diam*proj;
     float hit=pow(max(0.,dot(normalize(p-cameraPosition),sun)),5.);
     vec3 day=mix(vec3(.39,.55,.72),vec3(1.),smoothstep(.012,.13,sun.y));
     vec3 tint=vec3(.591,.767,.892)+solar*(.095+.27*hit+.18*j);
     float alpha=mix(.63,.46+.096*v.w,fleck)*min(1.,size*size);
     vec3 drift=mat3(modelViewMatrix)*(vel+2.*age*accel);
     vec2 motion=drift.xy-drift.z*eye.xy/eye.z;
     float len=length(motion);
     axis=len>.0001?vec2(motion.x,-motion.y)/len:vec2(1.,0.);
     float stretch=1.+min(.93,len*.18)*smoothstep(.51,1.62,size)*(1.-.6*fleck);
     spray=vec4(tint*day,min(.84,alpha*weight));
     tuft=vec4(x*1.98,r*3.8,fleck,stretch);
     gl_Position=projectionMatrix*eye;
     gl_PointSize=clamp(size*stretch,1.,mix(2.85,11.,fleck));
    }`,
   fragmentShader:`
    varying vec4 spray;
    varying vec4 tuft;
    varying vec2 axis;
    uniform sampler2D foamMap;
    void main(){
     vec2 coord=2.*gl_PointCoord-1.;
     vec2 q=vec2(dot(axis,coord),dot(vec2(-axis.y,axis.x),coord)*tuft.w);
     float d=dot(q,q);
     if(d>=1.)discard;
     float opacity=1.-smoothstep(.018,.977,d);
     if(tuft.z>.5){
      float pore=texture2D(foamMap,tuft.xy+q*vec2(.016,.013)).r;
      float shred=texture2D(foamMap,tuft.yx-q.yx*vec2(.024,.034)).r;
      opacity*=smoothstep(.09,.42,pore+.53*shred-.15*d);
     }
     gl_FragColor=vec4(spray.rgb,spray.a*opacity);
    }`
  })
  const drops=new T.Points(sprayGeo,sprayPaint)
  drops.frustumCulled=false;drops.name='Spindrift';drops.renderOrder=3;scene.add(drops)
  return (atHome)=>{
   const t=clock.value=window.Ocean?.time??s.time
   exhaust(atHome)
   sheet.visible=drops.visible=false
   if(atHome||lastTier<1||activeCamera!==camera||!window.Ocean){
    last=-1;return
   }
   if(end<t&&Math.hypot(s.vx-(s.current?.vx||0),s.vy-(s.current?.vy||0))+14*Math.abs(s.w)<.19){
    last=-1;return
   }
   const dt=t-last
   const reset=last<0||owner!==s||ship!==player||dt<0||dt>.35||Math.hypot(lastX-s.x,lastZ-s.y)>11
   if(dt>0||reset){
    contact(t,dt,reset)
    last=t;owner=s;ship=player;lastX=s.x;lastZ=s.y
   }
   if(end<t)return
   uniforms.vessel.value.set(s.x,s.y,s.h)
   uniforms.bridge.value=cameraView==='bridge'?1:0
   uniforms.pix.value=renderer.domElement.height*.5
   uniforms.foamMap.value=u.breaker?.value||u.grain.value
   uniforms.relief.value=u.bubbles?.value||u.grain.value
   uniforms.hasRidge.value=0
   if(u.wakeActive?.value&&u.wakeMap?.value&&u.localCurrent?.value){
    uniforms.ridgeMap.value=u.wakeMap.value
    uniforms.currentMap.value=u.localCurrent.value
    uniforms.ridgeCentre.value.copy(u.wakeCenter.value)
    uniforms.gridCentre.value.copy(u.currentOrigin.value)
    uniforms.hasRidge.value=1
   }
   sheet.visible=true
   drops.visible=lastTier===2
  }
 })()
 function setup(l){
  level=l;lamps.length=0;signals.length=0
  kit=new T.Group();kit.name='Port lights';world.add(kit)
  // Detail is independent of obstacle geometry and collision radii.
  if(l.harbor&&l.bounds)district(l,kit)
 }
 // An evergreen, two uneven broadleaf crowns, and a slender poplar. Draw
// the silhouettes once, retaining small holes and local crown normals.
let coastalTrees
function treeTexture(){
 if(coastalTrees)return coastalTrees
 const buf=new Uint8Array(512*256*4)
 let seed=78342
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 for(let id=0;id<4;id++){
  function dot(x,y,w,h,value,leaf){
   const minX=Math.max(2,Math.floor(x-w)),maxX=Math.min(125,Math.ceil(x+w))
   const minY=Math.max(0,Math.floor(y-h)),maxY=Math.min(254,Math.ceil(y+h))
   for(let k=minY;k<=maxY;k++)for(let j=minX;j<=maxX;j++){
    const a=(j-x)/w,b=(k-y)/h
    if(a*a+b*b>1)continue
    const n=(k*512+id*128+j)*4
    buf[n]=Math.min(255,(.781+.16*b+.2*rnd())*value)
    buf[n+1]=(a*.33+.5)*255;buf[n+2]=leaf;buf[n+3]=255
   }
  }
  const trunk=t=>63+Math.sin(5*t+id)*2.7+t*(id*3-4)
  for(let i=0;i<223;i++)dot(trunk(i/223),i,Math.max(.73,3.83-i*.017),1.36,61,0)
  const tips=[]
  for(let i=0;i<77;i++){
   const a=(i%2?-1:1),t=.14+rnd()*.76
   const pine=id===0,slim=id===3
   const spread=pine?55*(1.15-t):slim?42*Math.sqrt(t*(1.025-t))*2:54*Math.sqrt((t-.11)*(1.-t))*2.21
   const reach=spread*(.31+.68*rnd())*a
   const rise=pine?4+rnd()*8:slim?32+rnd()*21:12+rnd()*39
   const root=trunk(t)
   for(let j=0;j<28;j++){
    const f=j/28
    const x=root+reach*f,y=t*204+rise*f*(1.34-.34*f)
    dot(x,y,1.34-f*.58,1.24,71,0)
    if(j===26||j===18||j===10)tips.push([x,y,t])
   }
  }
  tips.sort((a,b)=>a[1]-b[1])
  for(const [x,y,t] of tips){
   const r=4.8+rnd()*8.6,v=63+rnd()*117+t*57
   for(let j=0;j<16;j++){
    const a=rnd()*Math.PI*2,d=r*rnd()
    dot(x+Math.cos(a)*d,y+Math.sin(a)*d*(id===0?.57:1.13),
     1.61+rnd()*4.95,1.71+rnd()*5.13,v*(.8+.36*rnd()),255)
   }
  }
 }
 const tex=new T.DataTexture(buf,512,256)
 tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter
 tex.generateMipmaps=true;tex.needsUpdate=true
 return coastalTrees=tex
}
// A 256 KiB tile shared by all districts. The same relief field supplies
// distant folds, local normals and the distribution of stands of trees.
let coastalRelief
function reliefTexture(){
 if(coastalRelief)return coastalRelief
 const cells=256,noise=new Float32Array(cells*cells),raw=new Float32Array(noise.length)
 const rgba=new Uint8ClampedArray(noise.length*4)
 let seed=719451
 for(let i=0;i<noise.length;i++)noise[i]=(seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296
 const off=(x,y)=>((y&255)<<8)+(x&255)
 function sample(x,y,s){
  const i=x&-s,j=y&-s
  let u=(x-i)/s,v=(y-j)/s
  u*=u*(3-2*u);v*=v*(3-2*v)
  const a=noise[off(i,j)]*(1-u)+noise[off(i+s,j)]*u
  const b=noise[off(i,j+s)]*(1-u)+noise[off(i+s,j+s)]*u
  return a+(b-a)*v
 }
 for(let y=0;y<cells;y++)for(let x=0;x<cells;x++){
  const t=off(x,y),u=sample(x,y,32),v=sample(x+37,y+21,16),w=sample(x+7,y+31,8)
  const a=sample(x+13,y-33,4),b=sample(x-35,y,2)
  const band=.52*u+.286*v+.194*w
  const crest=1.-Math.abs(2*band-1)
  raw[t]=crest*.42+u*.25+v*.14+w*.09+a*.063+b*.027+noise[t]*.01
  rgba[t*4+3]=((.47*a+.29*b+.14*w+.1*noise[t])-.19)*424
 }
 for(let y=0;y<cells;y++)for(let x=0;x<cells;x++){
  const t=off(x,y)*4
  rgba[t]=(raw[t>>2]-.29)*403
  rgba[t+1]=128+1310*(raw[off(x-1,y)]-raw[off(x+1,y)])
  rgba[t+2]=128+1310*(raw[off(x,y-1)]-raw[off(x,y+1)])
 }
 const tex=new T.DataTexture(new Uint8Array(rgba.buffer),cells,cells)
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.minFilter=T.LinearMipmapLinearFilter
 tex.magFilter=T.LinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true
 return coastalRelief=tex
}
function district(l,kit){
 const quality=lastTier
 const {minX,maxX,minY,maxY}=l.bounds
 const x0=(minX+maxX)*.5,z0=(minY+maxY)*.5
 const radius=Math.hypot(maxX-minX,maxY-minY)*.5
 let seed=15013+Math.imul(l.stageNo||1,7343)
 const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
 const angle=Math.PI*2
 const uniforms={sunDir:u.sunDir,waterLook:u.waterLook,fineMask:u.grain,landform:{value:reliefTexture()}}
 // Continuous coastal relief in three depth bands. Both sides of every
 // ridge share its smoothly varying spine. Smaller folds run down-valley.
 const segments=[288,624,1424][quality],rings=[6,9,14][quality]
 const count=3*(segments+1)*(rings+1)
 const pos=new Float32Array(count*3),alt=new Float32Array(count*2)
 const IndexArray=count<=65535?Uint16Array:Uint32Array
 const indices=new IndexArray(18*segments*rings)
 let index=0
 const east=Math.sin(l.spawn.h),south=-Math.cos(l.spawn.h)
 // Closed, independently seeded profiles. Preserve broad ranges and
 // erode their edges at progressively smaller scales down to the treeline.
 const samples=coastalRelief.image.data
 function profile(x,y){
  const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j
  const o=(j&255)<<10,r=((j+1)&255)<<10,k=(i&255)<<2,n=((i+1)&255)<<2
  return ((samples[o+k]*(1-u)+samples[o+n]*u)*(1-v)+(samples[r+k]*(1-u)+samples[r+n]*u)*v)/255-.54
 }
 for(let belt=0;belt<3;belt++){
  const base=belt*(segments+1)*(rings+1)
  const phases=Array.from({length:18},()=>angle*rand())
  const start=radius+307+belt*375
  for(let i=0;i<=segments;i++){
   const a=angle*(i%segments)/segments,si=Math.sin(a),co=Math.cos(a)
   const axis=Math.max(0,si*east+co*south)
   const estuary=1.-.433*axis**6
   const bend=a+.114*Math.sin(3*a+phases[0])+.026*Math.sin(7*a+phases[1])
   const swell=.022*Math.cos(3*bend+phases[2])+.014*Math.sin(5*bend+phases[3])
   const shoulder=.0081*Math.cos(11*bend+phases[4])+.0046*Math.cos(17*a+phases[5])
   const drift=.097*Math.sin(4*a+phases[6])+.045*Math.sin(9*bend+phases[7])
   const width=.49+.046*Math.sin(5*bend+phases[8])
   const shore=start+Math.sin(3*a+phases[9])*68+Math.sin(a*8+phases[1])*24
   const rx=si*114+phases[4]*47,rz=co*114+phases[3]*67
   const outcrop=profile(rx,rz),talus=profile(rx*4.7,rz*4.7)
   const h=Math.max(.023,.049+.029*belt+swell+shoulder+.035*outcrop+.009*talus)*estuary*(l.portBuildings?1.72:1)
   const crest=shore+460*(.5+drift)
   const detail=.0028*Math.cos(31*bend+phases[11])+.0019*Math.cos(59*a+phases[12])+
     .0013*Math.cos(93*bend+phases[13])+.00059*Math.cos(178*bend+phases[14])
   for(let j=0;j<=rings;j++){
    const r=j/rings,d=shore+475*r
    const t=Math.max(0,1-((r-.5-drift)/width)**2)
    const fold=bend+.035*Math.sin(6*bend+r*4.1+phases[10])+.007*Math.sin(a*26+1.72*r)
    const gullies=Math.cos(36*fold+phases[15])*3.68+Math.sin(58*a+r*3.24+phases[16])*1.43
    const crag=.53+.47*Math.cos(fold*17+phases[17])
    const spur=profile(rx+r*si*92,rz+r*co*92)
    const foldHeight=crest*(h+detail)+gullies*(.64+.88*crag)+spur*(8+17*(1.-t))
    const relief=foldHeight+(.79+1.34*crag)*talus
    const elevation=-12+(relief+12)*t*t*(1.71-.71*t)
    const p=base+i*(rings+1)+j
    pos[3*p]=x0+si*d;pos[3*p+1]=elevation;pos[3*p+2]=z0+co*d
    alt[2*p]=belt;alt[2*p+1]=crag
    if(j<rings&&i<segments){
     indices[index++]=p;indices[index++]=p+1;indices[index++]=p+rings+1
     indices[index++]=p+1;indices[index++]=p+rings+2;indices[index++]=p+rings+1
    }
   }
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.BufferAttribute(pos,3))
 geo.setAttribute('alt',new T.BufferAttribute(alt,2));geo.setIndex(new T.BufferAttribute(indices,1));geo.computeVertexNormals()
 const ridgeMat=new T.ShaderMaterial({
  uniforms:{...uniforms,rock:{value:paint.quarry||paint.quay},quarryN:{value:paint['quarry-n']||paint['apron-normal']},stoneH:{value:paint['quarry-h']||paint.quay}},side:T.DoubleSide,
  vertexShader:`attribute vec2 alt;varying vec2 attrs;varying vec3 p,n;
    void main(){attrs=alt;p=position;n=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 p,n;varying vec2 attrs;
   uniform vec3 sunDir;uniform vec4 waterLook;uniform sampler2D rock,quarryN,stoneH,landform,fineMask;
   void main(){
    vec3 ray=p-cameraPosition;
    float dist=length(ray),elev=max(0.,p.y);
    vec3 slope=normalize(n)*(n.y<0.?-1.:1.);
    float facing=max(0.,dot(normalize(ray),sunDir));
    float key=pow(facing,5.)*waterLook.y;
    // Cross-map two scales of erosion. The second lookup is deliberately
    // oblique so that long folds run into spurs rather than tiled terraces.
    vec2 q=p.xz+vec2(.16,.23)*p.y;
    vec4 field=texture2D(landform,q*.00109);
    vec2 bent=mat2(.812,.584,-.584,.812)*q+field.gb*6.;
    vec4 detail=texture2D(landform,bent*.00325);
    vec4 coppice=texture2D(landform,q*.00563+.159*detail.r);
    vec2 uv=bent*.0072;
    vec3 granite=texture2D(rock,uv).rgb;
    float seam=texture2D(stoneH,uv).r;
    vec3 grain=texture2D(quarryN,uv).rbg-.5;
    vec2 crossSlope=mat2(.812,-.584,.584,.812)*(detail.gb-.5);
    vec2 eroded=(field.gb-.5)*1.16+crossSlope*.72;
    vec3 normal=normalize(slope+vec3(eroded.x,.0,eroded.y)+grain*.47);
    float needles=texture2D(fineMask,q*.00142).r;
    float crowns=.48*coppice.a+.52*needles;
    float brush=.31*detail.a+.49*field.r+.2*detail.r;
    float band=smoothstep(.32,.697,.5*brush+.36*coppice.r+.21*attrs.y);
    float cliffs=smoothstep(.216,.598,1.-abs(normal.y)+.28*field.r+.12*detail.r-.137*crowns);
    float direct=smoothstep(-.22,.49,dot(normal,sunDir));
    float ridge=smoothstep(.34,.86,.69*field.r+.31*detail.r);
    float occlusion=.51+.4*seam+.33*ridge+.18*(attrs.y-.5);
    vec3 forest=mix(vec3(.038,.087,.098),vec3(.163,.216,.116),band);
    forest*=.48+.91*crowns+.46*brush;
    vec3 stone=vec3(.373,.347,.312)*(.31+granite*1.39);
    vec3 land=mix(forest,stone,cliffs)*occlusion;
    land*=vec3(.59,.73,.986)+vec3(1.44,1.089,.708)*direct;
    land+=vec3(.143,.114,.079)*direct*cliffs;
    // Shadow pockets under broken cloud soften distant ridge crossings.
    float lightPatch=smoothstep(.27,.72,field.a*.51+detail.r*.23+field.r*.26);
    land*=.61+.291*lightPatch+.31*(needles-.5);
    float air=1.-exp(-max(.0,dist-77.)*.000395);
    float vapor=exp(-elev*.023)*(.21+.22*brush);
    float depth=min(.854,.066+air*.817+vapor*.64+.055*attrs.x);
    vec3 haze=mix(vec3(.534,.66,.771),vec3(.971,.663,.45),key);
    haze+=vec3(.077,.04,.016)*pow(facing,35.)*waterLook.y;
    vec3 outc=mix(land,haze,depth);
    // Backlighting filters through foliage on exposed ridges and saddles.
    outc+=vec3(.192,.119,.049)*key*(.31+.87*ridge+.24*crowns);
    outc+=vec3(.066,.048,.037)*vapor*(.32+lightPatch);
    float dusk=1.-smoothstep(.034,.086,sunDir.y);
    vec3 dark=mix(vec3(.039,.079,.131),vec3(.117,.171,.267),depth)*(.73+.21*attrs.x);
    dark+=.167*land+vec3(.117,.043,.048)*key*(.57+.24*attrs.x+vapor);
    gl_FragColor=vec4(mix(outc,dark,dusk),1.);
   }`
 })
 const slopes=new T.Mesh(geo,ridgeMat)
 if(l.portBuildings)slopes.name='Co-op ridges'
 kit.add(slopes)
 // The same batch holds bridge girders and city blocks. Positive tags
 // encode a facade seed. Negative tags retain the bridge's animation IDs.
 // Pack each quad's four distinct vertices directly into a single buffer.
 // The indexed layout is reused for the thousands of residential galleries.
 let packed=new Float32Array([4096,25600,79872][quality]*11),cursor=0
 let horizon=0,finish=0
 function face(a,b,c,d,w,h,tag,light){
  if(cursor+44>packed.length){
   const grown=new Float32Array(packed.length*2)
   grown.set(packed);packed=grown
  }
  for(let i=0;i<4;i++){
   const v=i===0?a:i===1?b:i===2?c:d
   packed[cursor++]=v[0];packed[cursor++]=v[1];packed[cursor++]=v[2]
   packed[cursor++]=i===1||i===2?w:0;packed[cursor++]=i>=2?h:0
   packed[cursor++]=tag;packed[cursor++]=light
   packed[cursor++]=w;packed[cursor++]=h
   packed[cursor++]=horizon;packed[cursor++]=finish
  }
 }
 function block(x,z,w,d,y,h,tag,kind=0){
  const a=[x-w*.5,y,z-d*.5],b=[x+w*.5,y,z-d*.5],c=[x+w*.5,y,z+d*.5],e=[x-w*.5,y,z+d*.5]
  const rise=([x,y,z])=>[x,y+h,z]
  const A=rise(a),B=rise(b),C=rise(c),E=rise(e)
  finish=kind
  face(a,b,B,A,w,h,tag,0);face(b,c,C,B,d,h,tag,1);face(c,e,E,C,w,h,tag,2);face(e,a,A,E,d,h,tag,3)
  face(A,B,C,E,w,d,tag,4)
 }
 // Cable-stayed crossing. Its nearest point is outside the navigable boundary.
 const crossing=quality>0&&[1,4,6,9,14,18,23,27,30].includes(l.stageNo)
 const bridgeSpan=l.stageNo===30?259:157
 const back=Math.abs(east)*(maxX-minX)/2+Math.abs(south)*(maxY-minY)/2
 const roadDepth=back+82
 const roadOffset=bridgeSpan*(l.stageNo%2?.56:-.49)
 const beacons=[]
 if(crossing){
  const v=(a,y,z=0)=>[x0+east*(roadDepth+z)-south*(roadOffset+a),y,z0+south*(roadDepth+z)+east*(roadOffset+a)]
  const beam=(a,b,width,tint)=>{
   const left=new T.Vector3(...a),right=new T.Vector3(...b)
   const delta=right.clone().sub(left),length=delta.length()
   const dx=delta.normalize(),dy=dx.clone().cross(Math.abs(dx.y)>.98?new T.Vector3(east,0,south):new T.Vector3(0,1,0)).normalize().multiplyScalar(width*.5)
   const dz=dx.clone().cross(dy)
   function section(p){return [[1,1],[-1,1],[-1,-1],[1,-1]].map(([y,z])=>p.clone().addScaledVector(dy,y).addScaledVector(dz,z).toArray())}
   const L=section(left),R=section(right)
   for(let i=0;i<4;i++)face(L[i],L[(i+1)%4],R[(i+1)%4],R[i],width,length,-1,tint+.074*i)
  }
  const r=bridgeSpan,deck=r*.16,high=r*.56
  for(const s of [-1,1]){
   for(const dz of [-7,7]){
    beam(v(s*r,-3,dz),v(s*r,high,dz),r*.032,.41)
    if(dz<0)beam(v(s*r,high*.985,dz),v(s*r,high*.985,-dz),r*.035,.37)
    for(let i=1;i<=12;i++)for(const sign of [-1,1]){
     const x=s*r+sign*r*i/12.7
     beam(v(s*r,deck+(high-deck)*(.47+.042*i),dz),v(x,deck,dz),.65,.328)
    }
   }
   for(const h of [.23,.37,.63,.94])beam(v(s*r,h*high,7),v(s*r,h*high,-7),2.54,.43)
   for(const h of [-.013,.013])beam(v(s*r+h*r,deck,-7.5),v(s*r+h*r,high,-7.5),.37,.803)
   beacons.push([...v(s*r,high+1,-7),15,.99,.106,.048,5])
   for(let j=0;j<8;j++)beam(v(s*(r*2+j*58),-7),v(s*(r*2+j*58),deck),5,.13)
  }
  const end=2*r+7*58
  for(let j=-1;j<=1;j++)beam(v(-end,deck,j*6),v(end,deck,j*6),j===0?6:3.5,.19)
  for(const side of [-1,1]){
   for(const y of [1.96,2.78])beam(v(-end,deck+y,side*7.74),v(end,deck+y,side*7.74),.28,.435)
   for(let k=0;k<end*2;k+=9)beam(v(k-end,deck+1.7,side*7.74),v(k-end,deck+2.84,side*7.74),.27,.284)
  }
  // Luminaires sit above the side beam, not inside the bridge box girder.
  for(let j=-end;j<end;j+=36){
   beam(v(j,deck+1.58,-7.74),v(j,deck+9.3,-7.74),.285,.264)
   beam(v(j,deck+9.24,-7.74),v(j,deck+9.9,-5.69),.31,.23)
   beacons.push([...v(j,deck+9.8,-5.69),11,1,.619,.216,4])
  }
  // Two lanes share the single skyline draw call. Equal speed within each
  // lane preserves the gaps. Bring vehicle ends around beyond the abutments.
  if(quality===2)for(let car=0;car<44;car++){
   const s=car%2?1:-1,truck=car%6===0||car%7===0,z=s*4.91
   const tag=-8-car*4,h=truck?2.99:1.02,w=truck?2.44:1.84,size=truck?10.2:4.9
   const body=(dx,y,length,height,width,code)=>{
    const corner=(a,b,h)=>v(dx+a*length*.5,deck+1.83+y+h,z+b*width*.5)
    const ring=h=>[corner(-1,-1,h),corner(1,-1,h),corner(1,1,h),corner(-1,1,h)]
    const foot=ring(0),top=ring(height)
    for(let i=0;i<4;i++){
     const j=(i+1)%4
     face(foot[i],foot[j],top[j],top[i],length,height,code,.469+.126*(i%2))
    }
    face(...top,length,width,code,.76)
   }
   body(0,0,size,h,w,tag)
   body(s*(truck?size*.56:.2),.98,truck?2.72:2.75,truck?1.55:.57,w*.915,tag-1)
   for(const dir of [-1,1])body(s*dir*(size*.5+.086),.72,.19,.39,w*.95,tag-(dir>0?2:3))
  }
 }
 // Keep the city on a continuous embankment, even in views along a
 // breakwater where the main quay does not mask the first row of blocks.
 const inset=24,depth=442
 for(const side of [-1,1]){
  block(x0,z0+side*((maxY-minY+depth)*.5+inset),maxX-minX+2*(depth+inset),depth,-4,6.37,1,3)
  block(x0+side*((maxX-minX+depth)*.5+inset),z0,depth,maxY-minY+2*inset,-4,6.37,1,3)
 }
 // Lay out non-overlapping parcels in clusters behind the quay. The
 // bridge deck and the centre of the shipping channel keep clear sightlines.
 const candidates=(l.portBuildings?[230,510,850]:[139,382,784])[quality],lots=[],grid=new Map()
 const address=(x,z)=>Math.floor(x/58)*1024+Math.floor(z/58)
 for(let i=0;i<candidates;i++){
  const a=angle*(i+rand()*.9)/candidates,dirX=Math.sin(a),dirZ=Math.cos(a)
  const limit=Math.min((maxX-minX)*.5/Math.abs(dirX),(maxY-minY)*.5/Math.abs(dirZ))
  const distance=86+Math.sqrt(rand())*266
  const x=x0+dirX*(limit+distance),z=z0+dirZ*(limit+distance)
  const w=14+rand()*21,d=12+rand()*19
  const along=Math.abs(-south*(x-x0)+east*(z-z0)-roadOffset)
  const axial=east*(x-x0)+south*(z-z0)
  if(crossing&&Math.abs(axial-roadDepth)<42)continue
  const addr=address(x,z)
  let empty=true
  for(let n=-1;n<=1&&empty;n++)for(let m=-1;m<=1&&empty;m++){
   const list=grid.get(addr+n*1024+m)
   if(list&&list.some(o=>Math.abs(x-o.x)<(w+o.w)*.5+5&&Math.abs(z-o.z)<(d+o.d)*.5+5))empty=false
  }
  if(!empty)continue
  const cluster=.5+.28*Math.cos(5*a+1.07)+.16*Math.sin(13*a)+.076*Math.sin(21*a)
  const harbour=crossing&&axial>back-72&&along<bridgeSpan*2.05
  const district=harbour?.32:1.13
  const potential=district*(.55+.45*Math.min(1,distance/262))*Math.pow(Math.max(.03,cluster),1.65)
  const floors=Math.floor(2+rand()*4+(6+18*rand())*potential)
  const h=floors*3.26+3.5
  const tag=rand()*83+.74
  const lot={x,z,w,d,h,tag,addr}
  lots.push(lot)
  if(!grid.has(addr))grid.set(addr,[])
  grid.get(addr).push(lot)
 }
 for(const {x,y:z,w,d,height:h} of l.portBuildings||[]){
  const addr=address(x,z),lot={x,z,w,d,h,tag:rand()*83+.74,addr}
  lots.push(lot)
  if(!grid.has(addr))grid.set(addr,[])
  grid.get(addr).push(lot)
 }
 for(const o of lots){
  const {x,z,w,d,h,tag,addr}=o
  // Bake the surrounding buildings' apparent height into each parcel.
  // This prevents uniform illumination extending to the foot of the towers.
  let mask=0
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   for(const q of grid.get(addr+i*1024+j)||[]){
    if(q===o)continue
    const gap=Math.max(6,Math.hypot(x-q.x,z-q.z)-.22*(w+d+q.w+q.d))
    mask=Math.max(mask,q.h*(1-Math.min(1,gap/84)))
   }
  }
  horizon=Math.min(42,mask*.78)
  const setback=h>33&&rand()>.54
  const first=setback?Math.floor(h*.48/3.26)*3.26+3.5:h
  block(x,z,w,d,-3,first+3,tag)
  let W=w,D=d,X=x,Z=z
  if(setback){
   W*=.73+rand()*.19;D*=.78+rand()*.16
   X+=(rand()-.5)*(w-W);Z+=(rand()-.5)*(d-D)
   block(X,Z,W,D,first,h-first,tag)
  }
  if(h>21&&quality>0){
   const height=1.7+rand()*3.4
   const dx=X+W*(rand()-.5)*.35,dz=Z+D*(rand()-.5)*.38
   block(dx,dz,Math.min(7.3,W*.46),Math.min(7.1,D*.37),h,height,tag,1)
   if(quality===2&&rand()<.56){
    for(let j=-1;j<=1;j++)block(X+j*W*.2,Z+D*.365,W*.15,2.14,h,1.36,tag,2)
   }
   if(h>44&&rand()<.27){
    const H=4.8+rand()*7.5
    block(dx,dz,.34,.34,h+height,H,tag,1)
    beacons.push([dx,h+height+H,dz,4.62,.993,.142,.057,5])
   }
  }
  // A mix of apartment galleries, glass corner bays and maintenance
  // cores breaks the common block profile. Face the occupied balconies
  // towards the water and keep them clear of the service lanes.
  if(quality>0){
   const kind=tag%1
   const toward=Math.abs(z-z0)>Math.abs(x-x0)
   const dir=toward?Math.sign(z0-z):Math.sign(x0-x)
   const frontZ=toward?dir:0,frontX=toward?0:dir
   const width=toward?w:d,span=toward?d:w
   function facade(pos,lift,reach,breadth,height,thick,finish){
    const x1=x+pos*frontZ+(span*.5+reach)*frontX
    const z1=z-pos*frontX+(span*.5+reach)*frontZ
    block(x1,z1,toward?breadth:thick,toward?thick:breadth,lift,height,tag,finish)
   }
   if(kind<.35&&first>21){
    facade(.24*width,2.3,.24,Math.max(2.1,.122*width),first-1.72,1.53,5)
    if(quality===2&&Math.max(Math.abs(x-x0)-(maxX-minX)*.5,Math.abs(z-z0)-(maxY-minY)*.5)<245){
     for(let j=6.64;j<first-1;j+=3.26){
      facade(-.19*width,j,.57,.46*width,.51,1.34,4)
     }
    }
   }else if(kind<.665&&first>17){
    facade(-.42*width,2.3,.57,3.14,first-1.64,1.41,6)
    if(h>35&&kind<.51)facade(.42*width,2.3,.57,3.14,first-1.64,1.41,6)
   }
   if(h>17&&quality===2){
    block(X,Z,W+.52,D+.52,h-.44,.59,tag,4)
    if(kind>.76&&h>33){
     const rise=1.8+6*kind
     block(X,Z,W*.64,D*.66,h,rise,tag,6)
     block(X,Z,W*.66,D*.68,h+rise,.48,tag,4)
    }
   }
  }
  if(h>31&&quality===2&&rand()<.5){
   const side=rand()>.5?1:-1
   block(x+side*(w*.5-.63),z+rand()*d*.37,2.45,d*.22,2,first-1.2,tag,1)
  }
 }
 const shell=new T.BufferGeometry()
 const cornerCount=cursor/11
 const quads=cornerCount<=65535?new Uint16Array(cornerCount*1.5):new Uint32Array(cornerCount*1.5)
 for(let i=0,j=0;i<cornerCount;i+=4){
  quads[j++]=i;quads[j++]=i+1;quads[j++]=i+2
  quads[j++]=i+2;quads[j++]=i+3;quads[j++]=i
 }
 shell.setIndex(new T.BufferAttribute(quads,1))
 const store=new T.InterleavedBuffer(packed.subarray(0,cursor),11)
 shell.setAttribute('position',new T.InterleavedBufferAttribute(store,3,0))
 shell.setAttribute('uv',new T.InterleavedBufferAttribute(store,2,3))
 shell.setAttribute('spec',new T.InterleavedBufferAttribute(store,2,5))
 shell.setAttribute('parcel',new T.InterleavedBufferAttribute(store,4,7))
 const skyline=new T.Mesh(shell,new T.ShaderMaterial({
  side:T.DoubleSide,uniforms:{...uniforms,skyTex:u.skyTex,cityCenter:{value:new T.Vector4(x0,z0,(maxX-minX)/2,(maxY-minY)/2)},road:{value:new T.Vector3(-south,east,2*bridgeSpan+7*58)}},
  vertexShader:`attribute vec2 spec;attribute vec4 parcel;varying vec4 building;varying vec2 style,m;varying vec3 ray;
   uniform vec4 waterLook;uniform vec3 road;
   void main(){
    vec3 pos=position;
    if(spec.x<=-8.){
     float id=floor((-spec.x-8.)*.25);
     float dir=mod(id,2.)*2.-1.;
     float t=(13.46+dir*1.05)*waterLook.w;
     float slot=floor(id*.5)+.243*sin(9.76*id)+.64*dir;
     pos.xz+=road.xy*dir*(mod(t+slot*road.z/11.,road.z*2.)-road.z);
    }
    building=parcel;style=spec;m=uv;ray=pos-cameraPosition;
    gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
   }`,
  fragmentShader:`varying vec2 style,m;varying vec3 ray;varying vec4 building;
   uniform vec3 sunDir;uniform vec4 waterLook;uniform sampler2D skyTex,landform;uniform vec4 cityCenter;
   float hash(vec2 q){
    vec3 p=fract(vec3(q.xyx)*vec3(.1031,.103,.0973));
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
   }
   // Filter mullions and windows by their projected pixel footprint.
   vec2 cells(vec2 p,vec2 fill){
    vec2 a=clamp(fwidth(p),vec2(.01),vec2(1.));
    vec2 q=abs(fract(p)-.5)*2.;
    vec2 exact=1.-smoothstep(fill-a,fill+a,q);
    return mix(exact,fill,smoothstep(vec2(.44),vec2(1.),a));
   }
   vec3 skyGlass(vec3 r){
    vec3 overcast=mix(vec3(.225,.36,.494),vec3(.59,.704,.771),smoothstep(-.11,.41,r.y));
    if(waterLook.x<.1)return overcast;
    float angle=atan(r.x,-r.z)-atan(sunDir.x,-sunDir.z);
    float u=waterLook.x>1.5?.6:waterLook.x>.5?.618:.705;
    float h=max(.0,r.y);
    float y=.516+(h-sunDir.y)*(.353+.123*waterLook.y);
    y=mix(y,.514+h*.429,smoothstep(.15,.34,sunDir.y));
    if(waterLook.x>1.5)y=.501+asin(min(.9999,h))*.31831;
    if(waterLook.x>2.5)y=.505+h*.74;
    vec3 sky=texture2D(skyTex,vec2(u+angle*.15915494,clamp(y,.51,.983)),1.).rgb;
    return mix(overcast,sky,.77);
   }
   void main(){
    vec3 D=normalize(ray);
    float dist=length(ray);
    float facing=max(0.,dot(D,sunDir));
    float light=pow(facing,7.)*waterLook.y;
    float dusk=1.-smoothstep(.034,.086,sunDir.y);
    float haze=clamp((dist-90.)*.00079,.075,.72);
    vec3 fog=mix(vec3(.525,.664,.775),vec3(.93,.646,.48),light);
    if(style.x<0.){
     vec3 c=(vec3(.125,.208,.29)+style.y*vec3(.485,.372,.259)+vec3(.21,.121,.053)*light*style.y)*vec3(.64,.6,.58);
     haze*=.565;
     vec3 night=mix(c*vec3(.26,.304,.389),vec3(.059,.152,.286),haze*.74);
     night+=vec3(.116,.066,.049)*light;
     if(style.x<=-8.){
      float part=mod(-floor(style.x+.25),4.);
      float paint=fract(floor(-style.x*.25)*.613);
      vec3 body=paint>.84?vec3(.67,.229,.14):vec3(.174,.254,.304)+paint*.74;
      if(part>.5)body=vec3(.098,.182,.245);
      c=body*style.y;night=c*.32;
      if(part>1.5)night+=part<2.5?vec3(1.3,1.06,.84):vec3(1.,.086,.02);
     }
     gl_FragColor=vec4(mix(mix(c,fog,haze+.082*light),night,dusk),1.);
     return;
    }
    vec3 N=style.y<.5?vec3(0.,0.,-1.):style.y<1.5?vec3(1.,0.,0.):style.y<2.5?vec3(0.,0.,1.):style.y<3.5?vec3(-1.,0.,0.):vec3(0.,1.,0.);
    float seed=floor(style.x*91.+.5);
    float kind=hash(vec2(seed,17.));
    float variant=hash(vec2(seed,83.));
    float glassTower=step(.65,kind);
    float masonry=1.-step(.235,kind);
    float elevation=max(0.,cameraPosition.y+ray.y);
    float shelter=smoothstep(.0,building.z+7.,elevation);
    float lighting=max(0.,dot(N,sunDir))*(.225+.775*shelter);
    vec3 solar=mix(vec3(.945,.933,.895),vec3(1.,.719,.411),waterLook.y);
    vec3 pale=mix(vec3(.391,.396,.39),vec3(.847,.799,.713),variant);
    vec3 clad=mix(pale,vec3(.41,.442,.46),glassTower);
    clad=mix(clad,vec3(.55,.393,.279),masonry*.62);
    vec3 irradiance=vec3(.37,.465,.553)*(.703+.294*shelter)+solar*lighting*.803;
    vec3 c=clad*irradiance;
    vec3 illuminated=vec3(0.);
    if(style.y<3.5&&building.w<.5){
     vec2 size=max(vec2(1.),building.xy);
     vec2 rhythm=vec2(mix(2.73,1.63,glassTower)+.43*variant,3.264);
     vec2 bays=max(vec2(1.),floor(size/rhythm+.5));
     vec2 t=m*bays/size;
     vec2 faceUV=vec2(m.x+seed,ray.y+cameraPosition.y);
     vec4 grit=texture2D(landform,faceUV*vec2(.067,.017));
     float salt=.66*grit.r+.34*grit.a;
     float column=hash(vec2(floor(t.x*.33),seed));
     float fluting=cells(t*vec2(.33,1.),vec2(.876,.889)).x;
     vec2 id=floor(t);
     float apartment=hash(id+vec2(seed,seed+14.));
     float group=hash(vec2(floor(t.x*.25)+seed,id.y));
     float floorTone=hash(vec2(id.y,seed+9.));
     float service=step(.888,group)*step(.5,masonry);
     float clearWindow=step(.15,apartment);
     vec2 fill=mix(vec2(.65,.53),vec2(.939,.772),glassTower);
     fill=mix(fill,vec2(.548,.58),masonry);
     vec2 pane=cells(t,fill);
     vec2 mullion=cells(t*vec2(2.,1.),vec2(.933,.965));
     float cover=pane.x*pane.y;
     float reveal=1.-cells(t,vec2(.895,.934)).y;
     float edge=smoothstep(.04,.46,min(m.x,size.x-m.x));
     float band=1.-cells(t*vec2(.2,1.),vec2(.875,.955)).x;
     float crown=smoothstep(.03,.42,abs(size.y-m.y-.35));
     c*=.806+floorTone*.128-.21*band-.282*reveal-.34*service;
     c*=.898+.23*salt+.149*(column-.5);
     vec3 tile=variant<.37?vec3(.448,.338,.279):vec3(.273,.396,.436);
     c=mix(c,tile*irradiance,step(.61,column)*(1.-fluting)*.71);
     c+=vec3(.076)*lighting*(1.-crown);
     // Reflected panorama follows both the solar orientation and the actual
     // camera, with small variations in individual coated glass panels.
     vec3 refl=reflect(D,N);
     refl.y+=.021*(apartment-.5)+.013*(group-.5);
     refl=normalize(refl);
     float glint=max(.0,dot(refl,sunDir));
     float fresnel=pow(max(0.,1.-abs(dot(D,N))),3.);
     vec3 glass=skyGlass(refl);
     glass=mix(vec3(.107,.14,.161),glass,smoothstep(-.087,.107,refl.y));
     glass*=mix(vec3(.475,.617,.678),vec3(.591,.674,.695),variant);
     glass*=.31+.178*shelter+.143*glassTower+.27*apartment+.12*fresnel;
     glass+=solar*(pow(glint,87.)*.38+pow(glint,842.)*1.42)*shelter;
     glass=mix(glass,clad*.39,(1.-clearWindow)*.58);
     glass*=.775+.225*mullion.x;
     c=mix(c,glass,cover*edge);
     c*=.925+.075*edge;
     float grille=1.-cells(t+vec2(.0,.19),vec2(.941,.946)).y;
     float rail=grille*step(.36,column)*(1.-glassTower);
     c=mix(c,clad*irradiance*.87,rail);
     float cornice=1.-cells(t*vec2(1.,.5),vec2(.972,.948)).y;
     c*=1.-.182*cornice;
     float sill=1.-cells(t*vec2(1.,1.)+vec2(.0,.078),vec2(.876,.945)).y;
     c+=vec3(.086,.082,.072)*sill*lighting;
     float lit=step(.699,apartment*.61+group*.39)*step(.12,floorTone);
     float warm=step(.316,group);
     vec3 lamp=mix(vec3(.699,.819,.905),vec3(1.,.756,.477),warm);
     illuminated=lamp*lit*cover*edge*(.47+.5*floorTone+.23*apartment);
     c+=illuminated*.334*waterLook.y*step(.85,apartment);
    }else if(building.w>5.5){
     // External, glazed lift towers. Long vertical spandrels reflect
     // adjacent facades in cooler, darker bands than the main cladding.
     vec2 pane=cells(m/vec2(1.44,3.26),vec2(.845,.823));
     vec3 specular=skyGlass(reflect(D,N));
     c=mix(clad*irradiance*.76,specular*vec3(.28,.38,.431)*(.62+.38*shelter),pane.x*pane.y);
     illuminated=vec3(.425,.687,.763)*step(.76,kind)*pane.x*pane.y*.21;
    }else if(building.w>4.5){
     vec2 vent=cells(vec2(m.x*.54,m.y*.31),vec2(.496,.476));
     c*=.794-.61*vent.x*vent.y;
    }else if(building.w>3.5){
     float strip=smoothstep(.01,.35,m.y);
     c=mix(clad,vec3(.713,.731,.706),strip*.61)*irradiance*(.59+.52*strip);
    }else if(building.w>2.5){
     float curb=smoothstep(1.87,2.3,elevation);
     float pier=cells(m*vec2(.153,.05),vec2(.917,.995)).x;
     c=vec3(.25,.282,.285)*irradiance*(.51+.31*pier+.36*curb);
     if(style.y>3.5){
      vec2 wp=ray.xz+cameraPosition.xz;
      vec2 uv=abs(wp-cityCenter.xy)-cityCenter.zw;
      vec2 axis=uv.x>uv.y?vec2(wp.y,uv.x):vec2(wp.x,uv.y);
      vec4 dirt=texture2D(landform,wp*.018);
      float verges=smoothstep(32.,42.,axis.y)*(1.-smoothstep(73.,91.,axis.y));
      float road=smoothstep(23.,25.,axis.y)*(1.-smoothstep(33.,34.,axis.y));
      float lane=1.-cells(vec2(axis.x*.112,axis.y*.17),vec2(.495,.924)).y;
      lane*=step(.51,fract(axis.x*.096));
      c*=.67+.59*dirt.r;
      c=mix(c,vec3(.162,.223,.118)*(.52+dirt.a)*irradiance,verges);
      c=mix(c,vec3(.19,.194,.196)*irradiance+lane*.21,road);
     }
    }else{
     c*=.73+variant*.23;
     if(building.w>1.5)c*=.48+.38*cells(m*vec2(1.,4.),vec2(.92,.63)).y;
    }
    float vapor=exp(-elevation*.026);
    haze=clamp(1.-exp(-max(0.,dist-46.)*.00088)+vapor*.096,.055,.82);
    fog=mix(vec3(.54,.653,.739),vec3(.949,.677,.477),light);
    vec3 day=mix(c,fog,haze)+vec3(.095,.059,.035)*light;
    vec3 night=mix(c*vec3(.23,.29,.38),vec3(.082,.134,.209),haze);
    night+=vec3(.136,.062,.042)*light+illuminated*(1.-haze*.55);
    gl_FragColor=vec4(mix(day,night,dusk),1.);
   }`
 }))
 if(l.portBuildings)skyline.name='Co-op waterfront'
 kit.add(skyline)
 // The grove is one instanced batch. It is entirely outside the navigable
 // limits. Its innermost trees grow from the same apron as the city.
 if(quality){
  const roots=[],leaves=[]
  let code=45672+341*l.stageNo
  const rng=()=>((code=Math.imul(1664525,code)+1013904223>>>0)/4294967296)
  function plant(x,y,z,h,id,tint){
   roots.push(x,y,z,h)
   leaves.push(id,(.61+.34*rng())*(id===3?.68:id===0?.72:1.),tint)
  }
  const banks=[[minX,minY,1,0,maxX-minX],[maxX,maxY,-1,0,maxX-minX],
               [minX,maxY,0,-1,maxY-minY],[maxX,minY,0,1,maxY-minY]]
  for(const [x,z,v,w,len] of banks){
   const phase=rng()*5
   for(let i=-16;i<len+16;i+=quality===2?4.4:7.3){
    const group=Math.sin(phase+i*.047)+.49*Math.cos(i*.184)
    if(group<-.81)continue
    const green=.38+.24*Math.cos(i*.049)+.21*rng()
    for(let j=0;j<(quality===2?3:2);j++){
     const d=31+13*j+11*rng(),r=i+7*rng()
     const px=x+v*r+w*d,pz=z+w*r-v*d
     if(crossing&&Math.abs((px-x0)*east+(pz-z0)*south-roadDepth)<15)continue
     const h=(j===0?1.5+3.8*rng():4+j*3+7*rng())*(.91+.26*group)
     plant(px,2.135,pz,h,j===0?1:Math.floor(4*rng()),green)
    }
   }
  }
  // The silhouettes follow the actual high point of each radial profile.
  // Do not place trees in the valley that happens to be behind the crest.
  for(let band=0;band<(quality===2?3:2);band++){
   const stride=(segments+1)*(rings+1)*band
   for(let i=0;i<segments;i++){
    let best=stride+i*(rings+1)
    for(let j=1;j<rings;j++){
     const k=stride+i*(rings+1)+j
     if(pos[k*3+1]>pos[best*3+1])best=k
    }
    const p=best*3
    const h=(2.55+5.01*rng())*(.87+.28*Math.sin(.079*i))
    if(rng()<.09)continue
    plant(pos[p],pos[p+1]-h*.38,pos[p+2],h,rng()<.65?0:2,.17+.34*rng())
   }
  }
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0],3))
  g.setAttribute('root',new T.InstancedBufferAttribute(new Float32Array(roots),4))
  g.setAttribute('species',new T.InstancedBufferAttribute(new Float32Array(leaves),3))
  g.instanceCount=roots.length/4;g.setIndex([0,1,2,2,3,0])
  const windbreak=new T.Mesh(g,new T.ShaderMaterial({
   uniforms:{...uniforms,crownMap:{value:treeTexture()}},side:T.DoubleSide,
   vertexShader:`attribute vec4 root;attribute vec3 species;
    varying vec3 ray;varying vec4 tree;varying vec2 at;
    void main(){
     vec2 sight=root.xz-cameraPosition.xz;
     vec2 across=normalize(vec2(-sight.y,sight.x)+.00001);
     vec3 p=root.xyz;
     p.xz+=across*position.x*root.w*species.y;
     p.y+=root.w*position.y;
     ray=p-cameraPosition;
     at=vec2((species.x+position.x+.5)*.25,position.y);
     tree=vec4(species.z,species.x,root.y,position.x);
     gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
   fragmentShader:`uniform vec4 waterLook;uniform vec3 sunDir;
    uniform sampler2D crownMap,fineMask;
    varying vec3 ray;varying vec4 tree;varying vec2 at;
    void main(){
     vec4 leaf=texture2D(crownMap,at);
     if(leaf.a<.337)discard;
     leaf.rgb=clamp(leaf.rgb/max(.01,leaf.a),0.,1.);
     float speckle=texture2D(fineMask,at*vec2(.55,.344)).r;
     float d=length(ray);
     vec3 D=normalize(ray);
     float warmth=pow(max(.0,dot(D,sunDir)),5.)*waterLook.y;
     float side=dot(vec2(-D.z,D.x),sunDir.xz);
     float rim=smoothstep(.2,.51,abs(tree.w));
     float exposed=clamp(.56+side*(tree.w+.29*(leaf.g-.5))+.48*at.y,.06,1.);
     vec3 green=mix(vec3(.032,.066,.059),vec3(.242,.253,.098),tree.x);
     green=mix(vec3(.116,.084,.058),green,leaf.b);
     green*=.131+leaf.r*1.321+exposed*.35+.36*(speckle-.5);
     green*=vec3(.66,.741,.899)+vec3(.54,.431,.28)*exposed;
     green+=warmth*vec3(.397,.22,.052)*(rim*.45+.83*leaf.r);
     float height=max(0.,tree.z);
     float air=1.-exp(-max(.0,d-77.)*.000395);
     float mountain=.044+air*.81+.23*exp(-height*.023)+.059*smoothstep(40.,184.,height);
     float city=.04+.56*(1.-exp(-max(.0,d-61.)*.00109));
     float upland=smoothstep(3.,13.,height);
     float haze=clamp(mix(city,mountain,upland),.06,.83);
     vec3 mist=mix(vec3(.535,.654,.753),vec3(.966,.665,.448),warmth);
     vec3 c=mix(green,mist,haze);
     float dusk=1.-smoothstep(.034,.086,sunDir.y);
     vec3 dark=mix(.163*green,vec3(.132,.193,.289),haze*.89);
     dark+=vec3(.112,.047,.043)*warmth;
     gl_FragColor=vec4(mix(c,dark,dusk),1.);
    }`
  }))
  windbreak.name='Coastal windbreaks';windbreak.frustumCulled=false;kit.add(windbreak)
 }
 if(!quality)return
 const stars=beacons,pools=[]
 function glow(x,y,z,scale,r,g,b,flash=0){
  stars.push([x,y,z,scale,r,g,b,flash])
 }
 function amber(px,py,pz,w,r){
  glow(px,py,pz,w,1,.658,.256)
  lamps.push({x:px,y:py,z:pz,v:r,dist:Infinity})
 }
 const ground=(x,z,r)=>pools.push([x,z,r])
 const around=(o,x,y,z)=>new T.Vector3(x,y,z).multiply(o.scale).applyQuaternion(o.quaternion).add(o.position)
 world.traverse(o=>{
  if(!o.isMesh)return
  if(o.name==='coaster'){
   const at=(x,y,z)=>around(o.parent,...around(o,x,y,z).toArray())
   const p=at(0,21.47,17),f=at(0,14.9,-26)
   glow(p.x,p.y,p.z,3.25,.99,.096,.028,1)
   glow(f.x,f.y,f.z,3.75,1,.854,.626)
   for(const side of [-1,1]){
    const a=at(side*5,14.03,15.32)
    amber(a.x,a.y,a.z,4.08,1.14)
   }
  }
  if(o.name==='lamp')for(const side of [1,-1]){
   const p=around(o,side*1.65,9.88,0)
   amber(p.x,p.y,p.z,5.4,2.9);ground(p.x,p.z,7.6)
  }
  if(o.name==='auction')for(let i=-3;i<=3;i++){
   const p=around(o,-7.85,6.57,i*3)
   glow(p.x,p.y,p.z,3.62,1.,.69,.31)
   if(i%3===0)ground(p.x,p.z,5.2)
  }
  if(o.name==='works')for(const side of [1,-1])for(let i=-9;i<=9;i+=6){
   const p=around(o,i,6.48,side*9.27)
   glow(p.x,p.y,p.z,4.84,1,.625,.24);ground(p.x,p.z,5.3)
  }
  if(o.name==='gantry')for(const side of [-1,1]){
   const a=around(o,0,34.75,6*side),b=around(o,-28,22.95,side*6)
   glow(a.x,a.y,a.z,7.8,1,.096,.028,1)
   glow(b.x,b.y,b.z,8.3,.8,.894,1.)
   lamps.push({x:b.x,y:b.y,z:b.z,v:1.25,dist:Infinity})
  }
  if(o.name==='light'){
   const p=around(o,0,16.88,0)
   glow(p.x,p.y,p.z,23,1.,.69,.326,2)
   lamps.push({x:p.x,y:p.y,z:p.z,v:3.5,dist:Infinity})
  }
 })
 // Keep the lights in their own groups: asynchronously replacing a GLB
 // must never remove its side lights or tear down a glow material in use.
 function runningLights(owner,points,barge=false){
  const rack=new T.Group()
  rack.name=barge?'Tow corners':'Running lights'
  kit.add(rack)
  sparkle(rack,points)
  signals.push({owner,rack,barge})
 }
 if(bargeModel&&l.barge){
  const pts=[]
  for(const side of [-1,1])for(const dir of [-1,1]){
   pts.push([side*6.25,.57,dir*15.42,3.8,1,.827,.508,0])
  }
  runningLights(bargeModel,pts,true)
  const rack=signals[signals.length-1].rack
  const legs=new T.InstancedMesh(new T.CylinderGeometry(.076,.112,1.3,6),new T.MeshStandardMaterial({color:0x9d7137}),4)
  const caps=new T.InstancedMesh(new T.CylinderGeometry(.105,.105,.26,8),new T.MeshBasicMaterial({color:0xffd58a}),4)
  pts.forEach(([x,y,z],i)=>{
   legs.setMatrixAt(i,new T.Matrix4().makeTranslation(x,-.16,z))
   caps.setMatrixAt(i,new T.Matrix4().makeTranslation(x,y,z))
  })
  rack.add(legs,caps)
 }
 for(const [i,o] of l.traffic.entries()){
  const launch=o.trafficKind==='launch',width=launch?o.w*.409:o.w*.389
  const h=launch?o.l*.356:4.8,z=launch?-.31:-1.82
  runningLights(trafficModels[i].g,[
   [-width,h,z,2.81,1,.083,.034,3],[width,h,z,2.81,.093,1,.546,3],
   [0,launch?o.l*.591:6.93,.42,2.32,1,.916,.692,0],[0,launch?o.l*.163:2.15,.476*o.l,2.21,.87,.94,1,0]
  ])
 }
 // Galvanised stanchions at the edge, with a ring of sodium work lights.
 const fittings=[]
 for(const [x,z,x1,z1] of l.shorelines){
  const len=Math.hypot(x1-x,z1-z)
  if(len<25)continue
  const c=(x1-x)/len,sn=(z1-z)/len
  const side=HarborGeometry.containsLand(l,(x+x1)*.5-2*sn,(z+z1)*.5+2*c)?1:-1
  for(let i=10;i<len-3;i+=30){
   const px=x+c*i-sn*.89*side,pz=z+sn*i+c*.89*side
   if(Math.abs(px-minX)<2||Math.abs(px-maxX)<2||Math.abs(pz-minY)<2||Math.abs(pz-maxY)<2)continue
   if(!HarborGeometry.containsLand(l,px,pz))continue
   fittings.push([px,pz]);amber(px,4.24,pz,3.1,1.85);ground(px,pz,2.55)
  }
 }
 const post=new T.InstancedMesh(new T.CylinderGeometry(.072,.097,1.42,8),new T.MeshStandardMaterial({color:0x354858,metalness:.46,roughness:.51}),fittings.length)
 const cap=new T.InstancedMesh(new T.CylinderGeometry(.097,.1,.165,8),new T.MeshBasicMaterial({color:0xffce92,toneMapped:false}),fittings.length)
 const mtx=new T.Matrix4()
 fittings.forEach(([x,z],i)=>{post.setMatrixAt(i,mtx.makeTranslation(x,3.53,z));cap.setMatrixAt(i,mtx.makeTranslation(x,4.24,z))})
 kit.add(post,cap)
 if(pools.length){
  const spots=new T.InstancedMesh(new T.PlaneGeometry(2,2).rotateX(-Math.PI/2),new T.ShaderMaterial({
   uniforms,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
   vertexShader:'varying vec2 where;void main(){where=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
   fragmentShader:`varying vec2 where;uniform vec4 waterLook;uniform vec3 sunDir;void main(){
    float a=pow(max(0.,1.-dot(where,where)),2.);
    gl_FragColor=vec4(1.,.535,.18,(.145+.36*(1.-smoothstep(.034,.086,sunDir.y)))*a*waterLook.y);}`
  }),pools.length)
  pools.forEach(([x,z,r],i)=>spots.setMatrixAt(i,mtx.makeScale(r,1,r).setPosition(x,2.87,z)))
  kit.add(spots)
 }
 sparkle(kit,stars)
}
function sparkle(parent,list){
 const geom=new T.BufferGeometry()
 geom.setAttribute('position',new T.Float32BufferAttribute(list.flatMap(p=>p.slice(0,3)),3))
 geom.setAttribute('pulse',new T.Float32BufferAttribute(list.flatMap(p=>[p[3],p[7]]),2))
 geom.setAttribute('hue',new T.Float32BufferAttribute(list.flatMap(p=>p.slice(4,7)),3))
 const emitter=new T.Points(geom,new T.ShaderMaterial({
  uniforms:{waterLook:u.waterLook,sunDir:u.sunDir,res:{value:new T.Vector2()}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`attribute vec2 pulse;attribute vec3 hue;uniform vec4 waterLook;uniform vec2 res;
    varying vec3 tint;varying float power;uniform vec3 sunDir;
    void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      float d=max(.1,-p.z);
      gl_PointSize=clamp(res.y*pulse.x/d,3.,117.);
      tint=hue;power=(.31+.69*waterLook.y)*clamp(1.15-d*.00175,0.,1.);
      if(pulse.y==1.)power*=.28+.72*smoothstep(.46,.81,sin(waterLook.w*3.6));
      if(pulse.y==2.)power*=.43+1.6*pow(max(.0,cos(waterLook.w*2.083)),7.);
      if(pulse.y==3.)power=1.;
      float dusk=1.-smoothstep(.034,.086,sunDir.y);
      if(pulse.y>=4.){
       power=(.06*waterLook.y+.986*dusk)*clamp(1.2-d*.000266,.25,1.);
       if(pulse.y==5.)power=(.48+.46*sin(waterLook.w*2.35))*(.51+.62*dusk);
      }
      power*=1.+.46*dusk;gl_PointSize*=1.+.16*dusk;
      p.z+=min(.49,.13*pulse.x);
      gl_Position=projectionMatrix*p;
    }`,
  fragmentShader:`varying vec3 tint;varying float power;void main(){
    vec2 p=2.*gl_PointCoord-1.;
    float r=length(p);
    float hot=exp(-r*r*188.);
    float glow=.31*exp(-r*3.55)+.18*exp(-abs(p.y)*46.-abs(p.x)*4.);
    gl_FragColor=vec4(tint+(1.-tint)*hot*.75,power*(hot*2.+glow)*smoothstep(0.,.35,1.-r));
   }`
 }))
 emitter.onBeforeRender=(r)=>{r.getDrawingBufferSize(emitter.material.uniforms.res.value)}
 emitter.frustumCulled=false;emitter.renderOrder=5;parent.add(emitter)
}
function reflections(){
 for(const {owner,rack,barge} of signals){
  rack.visible=!home.open&&owner.visible&&cameraView!=='map'
  if(rack.visible){
   rack.position.copy(owner.position);rack.quaternion.copy(owner.quaternion)
   if(barge)rack.position.y+=owner.userData.fairlead422??1.6
  }
 }
 const now=performance.now()
 if(now-previousSort>340||ordered!==lamps.length){
  previousSort=now;ordered=lamps.length
  for(const lamp of lamps)lamp.dist=Math.hypot(lamp.x-s.x,lamp.z-s.y)/(1+lamp.y*.022)
  lamps.sort((a,b)=>a.dist-b.dist)
 }
 for(let i=0;i<8;i++){
  const l=lamps[i],k=u.lanterns.value[i]
  if(l)k.set(l.x,l.z,l.y,l.v*warm)
  else k.w=0
 }
}
let previousSort=0,ordered=-1


 // Hull space uses metres from midships, +z aft. Keep paint and marks locked
// to the vessel as it pitches and rolls. One lazily allocated set of swatches.
let emblem
function livery(){
 if(emblem)return emblem
 const canvas=document.createElement('canvas')
 canvas.width=1024;canvas.height=512
 const g=canvas.getContext('2d')
 g.fillStyle='#fff5db';g.font='bold 118px Arial, sans-serif';g.textAlign='center'
 g.fillText('TM 01',300,106,391)
 g.strokeStyle='#ffc654';g.lineWidth=13
 for(let j=0;j<3;j++){
  g.beginPath();g.moveTo(10+24*j,103);g.lineTo(31+24*j,25);g.stroke()
 }
 // Pack the registration and three independent weather fields in one atlas.
 // Below the pennant, 28 m of plating spans 1024 texels. Iron oxide, lime
 // deposits and water darkening are separate channels, not a baked tint.
 g.fillStyle='#000';g.fillRect(0,128,1024,384)
 g.save()
 g.beginPath();g.rect(0,132,1024,380);g.clip()
 g.globalCompositeOperation='lighter'
 let seed=4734
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 function run(z,y,len,spread,amount){
  const x=(14+z)*1024/28,top=510-y*39,w=spread*36
  // Several drips split beneath each lip. Keep the thinner accumulations
  // soft at a distance by rasterizing the taper before mip generation.
  for(let k=0;k<10;k++){
   const arc=(rnd()-.5)*w*2,d=x+arc
   const r=k<2?w*.54:.46+1.4*rnd()
   const h=len*39*(.34+.88*rnd())*(1.-.38*Math.abs(arc/w))
   const v=top+(rnd()-.42)*4.1
   const gradient=g.createLinearGradient(0,v,0,v+h)
   const c=k<2?'135,38,186':k%4?'255,0,75':'0,145,205'
   gradient.addColorStop(0,'rgba('+c+',.95)')
   gradient.addColorStop(.48,'rgba('+c+',.66)')
   gradient.addColorStop(1,'rgba('+c+',0)')
   g.globalAlpha=amount*(k<2?.32:.29+rnd()*.55)
   g.fillStyle=gradient
   g.beginPath();g.moveTo(d-r,v);g.lineTo(d+r,v)
   g.lineTo(d+r*.43,v+h*.43);g.lineTo(d+.25,v+h)
   g.lineTo(d-r*.5,v+h*.61);g.fill()
  }
  g.fillStyle='#ff3410'
  for(let k=0;k<33;k++){
   g.globalAlpha=amount*(.22+.63*rnd())
   g.fillRect(x+(rnd()-.5)*w*2.6,top+rnd()*rnd()*len*11-1.6,.5+2*rnd(),.6+1.2*rnd())
  }
 }
 // Measured fairleads, fender mounts and wash ports. The shorter marks at
 // the upper coaming are less exposed than those at the chain plates.
 for(const args of [
  [-12.23,3.08,1.42,.12,.98],[-10.8,2.18,1.43,.18,.82],[-9.14,2.53,1.62,.14,.86],
  [-8.29,3.03,.74,.07,.55],[-6.46,2.81,1.32,.12,.98],[-5.56,1.29,.96,.18,.58],
  [-4.37,2.56,1.39,.19,.91],[-2.47,2.12,1.17,.08,.79],[-1.08,2.41,1.84,.14,.96],
  [.81,1.4,1.07,.15,.74],[2.92,2.13,.98,.1,.56],[4.87,2.02,1.52,.13,.88],
  [6.8,2.04,1.11,.08,.82],[8.16,2.03,1.39,.15,.94],[10.13,1.99,.91,.12,.74],
  [11.88,2.22,1.28,.18,.98],[12.05,2.81,.48,.06,.6],
  [-5.36,4.38,1.11,.065,.49],[-1.38,4.27,.73,.083,.48],[3.99,4.2,.91,.064,.48],
  [1.34,3.14,.48,.059,.38],[-3.77,5.72,.48,.054,.46],[.32,5.64,.54,.059,.41]
 ])run(...args)
 // Abraded fragments run along the rubbing strake and the splash zone.
 for(let i=0;i<140;i++){
  const z=28*rnd()-14,h=i%3?.16+rnd()*.37:1.98-.079*z+rnd()*.23
  g.fillStyle=i%2?'#ef2b00':'#089e93'
  for(let j=0;j<7;j++){
   g.globalAlpha=.17+.43*rnd()
   g.fillRect((14+z)*1024/28+rnd()*14,510-h*39+rnd()*3,1+rnd()*8,.25+1.12*rnd())
  }
 }
 g.restore()
 const tex=new T.CanvasTexture(canvas);tex.anisotropy=4;emblem=tex;return tex
}
// Two axes of rolled steel, rain streaks and fine orange peel, prefiltered
// together. One 256 KiB swatch shared by all vessels at full resolution.
let enamel
function steelSwatch(){
 if(enamel)return enamel
 const size=256,rgba=new Uint8Array(size*size*4)
 let state=934822
 const rnd=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
 const bytes=new Float32Array(size*size)
 for(let i=0;i<bytes.length;i++)bytes[i]=rnd()
 const mix=(a,b,t)=>a+(b-a)*t
 function field(x,y,p,q){
  const u=x%p/p,v=y%q/q,i=~~(x/p),j=~~(y/q)
  const a=(j<<8)+i,b=(j<<8)+((i+1)%(size/p)),c=((j+1)%(size/q))<<8
  return mix(mix(bytes[a],bytes[b],u),mix(bytes[c+i],bytes[c+(b&255)],u),v)
 }
 for(let y=0,i=0;y<size;y++)for(let x=0;x<size;x++,i+=4){
  rgba[i]=255*(field(x,y,2,32)*.62+field(x,y,8,128)*.38)
  rgba[i+1]=255*(field(x,y,32,2)*.52+field(x,y,8,8)*.48)
  rgba[i+2]=255*bytes[i>>2]
  rgba[i+3]=255*(field(x,y,32,32)*.61+field(x,y,16,16)*.39)
 }
 enamel=new T.DataTexture(rgba,size,size)
 enamel.wrapS=enamel.wrapT=T.RepeatWrapping
 enamel.magFilter=T.LinearFilter;enamel.minFilter=T.LinearMipmapLinearFilter
 enamel.generateMipmaps=true;enamel.needsUpdate=true;return enamel
}
// A single indexed batch for fixed hardware, with handlaid cable, turned
// rollers and work lights. No per-frame allocations or independent draw calls.
function rig(vessel,id,deck,beam,roof,mast,z,after,lights){
 const pos=[],normal=[],rgb=[],index=[],lit=[]
 const boxGeom=new T.BoxGeometry(1,1,1),shaft=new T.CylinderGeometry(1,1,1,9)
 const steel=0x455862,white=0xeee7d6,rubber=0x1a262a,chrome=0xc3cbc6
 const brass=0xd09438,rope=0xc8a872,red=0xc44124
 const V=T.Vector3,p=new V(),up=new V(0,1,0),q=new T.Quaternion(),paintColor=new T.Color()
 function bake(g,x,y,z,w,h,d,col,rotation,glow=0){
  const k=pos.length/3,attrs=g.attributes
  paintColor.setHex(col)
  for(let i=0;i<attrs.position.count;i++){
   p.fromBufferAttribute(attrs.position,i)
   p.set(p.x*w,p.y*h,p.z*d);if(rotation)p.applyQuaternion(rotation)
   pos.push(p.x+x,p.y+y,p.z+z)
   p.fromBufferAttribute(attrs.normal,i);if(rotation)p.applyQuaternion(rotation)
   normal.push(p.x,p.y,p.z)
   lit.push(glow<0?glow*attrs.uv.getX(i)-attrs.uv.getY(i)*3-2:glow)
   rgb.push(paintColor.r,paintColor.g,paintColor.b)
  }
  for(const a of g.index.array)index.push(a+k)
 }
 const box=(x,y,z,w,h,d,color,light=0)=>bake(boxGeom,x,y,z,w,h,d,color,null,light)
 const post=(x,y,z,r,h,col,light=0)=>bake(shaft,x,y,z,r,h,r,col,null,light)
 function rod(a,b,r,col){
  const dir=new V(b[0]-a[0],b[1]-a[1],b[2]-a[2]),len=dir.length()
  q.setFromUnitVectors(up,dir.normalize())
  bake(shaft,(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,r,len,r,col,q)
 }
 function cable(path,rad,col,steps=16){
  const tube=new T.TubeGeometry(new T.CatmullRomCurve3(path.map(v=>new V(...v))),steps,rad,5)
  bake(tube,0,0,0,1,1,1,col,null,col===rope?-tube.parameters.path.getLength()*14:0);tube.dispose()
 }
 const [drumZ,bed,deckY,railX,railY,aftY,sternX,sternY,sternZ]={
  asd:[7.4,1.87,1.6,3.87,2.95,1.78,2.16,3.01,12.25],
  singleAsd:[8.5,1.63,1.2,3.48,2.8,1.56,3.08,2.19,12.29],
  single:[8,2.24,1.4,3.6,3.25,2.15,2.47,2.86,12.98],
  twin:[8.1,1.75,1.5,3.51,2.95,2.04,2.85,2.09,12.52]
 }[id]
 // Raised sole and roller frame under the pre-existing aft tow machinery.
 box(0,(bed+deckY)*.5-.045,drumZ,2.65,bed-deckY+.12,1.73,steel)
 box(0,aftY-.31,11.51,3.46,.62,1.13,steel)
 for(const side of [-1,1]){
  const x=railX*side,a=1.39*side,b=(id==='single'?1.71:1.97)*side
  box(2.77*side,aftY-.35,11.08,.61,.7,1.05,steel)
  // Raised rope bins keep the coils resting on steel at every stern rake.
  const reelX=1.82*side,reelZ=side>0?9.7:9.5,top=bed+.149
  box(reelX,(deckY+top)*.5-.094,reelZ,side>0?.84:1.02,top-deckY+.18,.56,steel)
  box(reelX,top-.026,reelZ,side>0?.88:1.06,.052,.60,rubber)
  // Mounts for outer life ring and navigation light.
  rod([1.83*side,deck+.47,3.25],[beam*side,deck+.47,3.25],.045,steel)
  rod([beam*side,deck-.44,3.26],[beam*side,deck+.48,3.26],.034,chrome)
  rod([3*side,deck-.9,3.26],[beam*side,deck-.44,3.26],.037,steel)
  post(beam*side,deck+.374,3.25,.111,.08,steel)
  // Aim deck illumination down the quarter. Tie its pedestal into the stack.
  const base={single:4.57,asd:5.32,twin:4.86,singleAsd:3.59}[id]
  rod([b,base,after],[b,roof-.1,after],.058,steel)
  rod([b,roof-.48,after],[b*.66,id==='asd'?5.46:Math.max(base,roof-1.62),after-1.56],.04,chrome)
  rod([b,roof-.17,after],[b*.75,roof-.17,after-1.12],.047,rubber)
  if(id==='single')rod([b*.75,roof-.17,after-1.12],[b*.32,roof-.17,after-1.12],.047,rubber)
  if(id!=='single')rod([b*.75,roof-.73,after-1.12],[b*.6,base-.62,after-2.46],.045,steel)
  box(b,roof+.187,after+.154,.42,.222,.025,0xffdf9f,1.42)
  rod([a,mast-1.09,z],[a*.21,mast-1.61,z],.032,chrome)
  // Served lifelines and protective sleeves between rail posts.
  for(let j=0;j<4;j++){
   const rz=7.1+.956*j
   cable([[x,railY-.58,rz],[x,railY-.65,rz+.46],[x,railY-.58,rz+.956]],.021,rope,6)
   rod([x,railY,rz+.26],[x,railY,rz+.63],.049,brass)
  }
  for(let j=0;j<5;j++){
   const rz=7.1+.956*j
   rod([x,railY-.6,rz],[x-side*.45,deckY-.19,rz],.033,steel)
  }
  // A white stern light at each quarter, on a gasket and protective cap.
  const sx=sternX*side
  post(sx,sternY-.17,sternZ,.095,.46,steel)
  post(sx,sternY+.083,sternZ,.167,.082,rubber)
  post(sx,sternY+.218,sternZ,.119,.2,0xffe5b9,1.74)
  post(sx,sternY+.34,sternZ,.16,.055,rubber)
  lights.push([sx,sternY+.225,sternZ,1.72,1.,.78,.49,0])
  if(id!=='single'){
   const xx=side*({asd:3.87,singleAsd:3.48,twin:3.51}[id])*.76
   const zz=id==='singleAsd'?7.02:6.31
   for(const sign of [-1,1])box(xx,(bed+deckY)*.5,zz+sign*.49,.69,bed-deckY+.13,.15,steel)
  }
  if(id==='asd'){
   // Aft ventilation grilles with individual overhung blades and toe guards.
   const xx=side*2.38
   box(xx,2.63,4.676,1.24,1.08,.16,white)
   box(xx,2.63,4.771,1.15,.97,.055,rubber)
   for(let j=-3;j<=3;j++)box(xx,2.63+j*.125,4.813,1.1,.049,.075,steel)
   box(xx,3.224,4.799,1.48,.092,.185,steel)
   box(xx,3.164,4.864,.89,.064,.056,0xffcf80,1.15)
   lights.push([xx,3.16,4.91,1.95,1.,.654,.294,0])
   rod([xx+.78*side,1.42,4.827],[xx+.78*side,3.41,4.827],.074,red)
   for(const ry of [1.81,2.57,3.13])post(xx+.78*side,ry,4.827,.09,.08,chrome)
   // Paired pressure hydrants with a plated coupling on the outboard branch.
   const hx=side*2.92,hz=8.04
   post(hx,2.09,hz,.153,.96,red)
   for(const y of [1.76,2.22,2.53])post(hx,y,hz,.2,.067,chrome)
   post(hx,2.6,hz,.101,.127,rubber)
   post(hx,2.67,hz,.222,.045,red)
   rod([hx,2.36,hz],[hx,2.36,hz+.291],.119,red)
   rod([hx,2.36,hz+.272],[hx,2.36,hz+.373],.143,brass)
   cable([[hx,2.31,hz+.356],[hx-.18*side,2.08,hz+.25],[hx,2.19,hz]],.017,chrome)
  }
 }
 // The running end goes over the level-wind, then back to the parking eye.
 // It ends inboard so it cannot interfere with simulated tow lines.
 const guide=drumZ+.819
 const guideY=bed+1.012
 const axle=(r,y,c)=>rod([-.85,y,guide],[.85,y,guide],r,c)
 axle(.103,guideY,steel)
 axle(.075,guideY+.329,chrome)
 const fx=-.551,fy=aftY+.348,fz=11.372
 cable([[.224,bed+1.38,drumZ+.08],[.174,bed+1.313,drumZ+.45],
  [.099,guideY+.16,guide],[-.15,(guideY+fy)*.5-.02,(guide+fz)*.5],[fx,fy,fz-.084]],.067,rope,27)
 box(fx,aftY+.158,fz,.28,.113,.47,steel)
 for(const side of [-1,1]){
  box(fx+.097*side,aftY+.268,fz,.063,.21,.159,steel)
  const x=.834*side
  box(x,bed+.786,guide,.115,1.083,.163,steel)
  box(x,guideY+.39,guide,.16,.071,.19,brass)
  box(x,bed+.325,guide,.23,.15,.181,rubber)
  for(const y of [guideY,guideY+.326])rod([x,y,guide],[x+side*.105,y,guide],.061,brass)
  // End cover, hub and countersunk bolts over the hydraulic drive.
  const end=side*1.308,axis=bed+.859
  rod([end,axis,drumZ],[end+side*.061,axis,drumZ],.304,steel)
  rod([end,axis,drumZ],[end+side*.086,axis,drumZ],.162,rubber)
  rod([end,axis,drumZ],[end+side*.108,axis,drumZ],.085,brass)
  for(let l=0;l<6;l++){
   const c=l*Math.PI/3,by=axis+.245*Math.cos(c),bz=drumZ+.245*Math.sin(c)
   rod([end+side*.053,by,bz],[end+side*.087,by,bz],.029,chrome)
  }
  cable([[side*1.172,bed+.922,drumZ+.298],[side*1.251,bed+.796,drumZ+.577],
   [side*1.242,bed+.392,drumZ+.725],[side*1.124,bed+.241,drumZ+.703]],.039,rubber,9)
  for(const dir of [-1,1])post(fx+.091*side,aftY+.225,fz+dir*.162,.028,.053,chrome)
 }
 rod([fx-.159,fy,fz],[fx+.159,fy,fz],.057,brass)
 cable([[fx,fy,fz-.154],[fx,fy+.046,fz],[fx,fy,fz+.085],[fx,fy-.071,fz],[fx,fy-.018,fz-.148]],.042,rope,11)
 // Insulated all-round masthead light above the scanner's sweep.
 post(0,mast-.62,z,.073,1.88,steel)
 post(0,mast+.35,z,.129,.096,rubber)
 post(0,mast+.508,z,.099,.23,0xffedd0,1.95)
 post(0,mast+.63,z,.113,.045,steel)
 lights.push([0,mast+.515,z,2.24,1,.93,.78,0])
 // Lacing runs around the tyres which are already moulded into the GLBs.
 // Each survey row stores the eye station, centre height, outside face,
 // tyre radius, anchor width/height and the rake of the frame.
 if(lastTier===2){
  const ochre=0xeeb53c,cast=0x28363a,sky=0xb9cace,sea=0x246368
 const ring=new T.TorusGeometry(1,.105,5,22)
 const around=(x,y,z,r,color,angle)=>bake(ring,x,y,z,r,r,r,color,angle)
 function hoop(axis){return new T.Quaternion().setFromUnitVectors(new V(0,0,1),new V(...axis).normalize())}
 const thruX=hoop([1,0,0]),thruY=hoop([0,1,0])
 function wheel(x,y,z,r){
  around(x,y,z,r,red,thruX)
  rod([x-.067,y,z],[x+.067,y,z],.051,brass)
  for(let j=0;j<4;j++){
   const a=j*Math.PI*.5+.35
   rod([x,y,z],[x,y+r*Math.cos(a),z+r*Math.sin(a)],.017,red)
  }
 }
  for(const side of [-1,1]){
   const X=t=>side*t
   // Two clevises on the rubbing strake restrain each pendant. Cable tails
   // turn through the inner bead and disappear into the rear of the fender.
   const tires=id==='asd'?[
    [-11.43,2.67,3.73,.624,2.54,3.31,.67],[-9.22,2.21,4.71,.648,3.66,3.08,.235],
    [-5.76,1.61,5.41,.64,4.59,2.69,.13],[-2.09,1.13,5.43,.64,4.8,2.31,.02],
    [1.65,.84,5.39,.628,4.66,1.98,-.04],[5.26,.81,5.34,.635,4.275,2.02,-.11],
    [8.45,1.15,4.99,.64,3.70,2.28,-.062],[11.9,1.6,4.46,.64,3.121,2.51,-.51]
   ]:[]
   for(const [tz,ty,tx,r,ax,ay,rake] of tires){
    const color=tz<-8.85?ochre:0x9e9873
    for(const end of [-1,1]){
     const off=end*r*.54,sz=tz+off,anchor=ax+off*rake
     box(X(anchor),ay,sz,.22,.19,.175,cast)
     rod([X(anchor+.07),ay,sz],[X(anchor+.156),ay,sz],.046,brass)
     cable([[X(anchor+.11),ay,sz],[X(tx-.19+rake*off*.72),ty+r*1.05,tz+off*.72],
            [X(tx+.028+rake*off*.45),ty+.78*r,tz+off*.45],
            [X(tx+.034),ty+.54*r,tz+off*.26],[X(tx-.28),ty+.45*r,tz+off*.2]],.031,color,11)
    }
   }
   if(id==='asd'){
    // Fore and aft tyres sit roughly normal to the transom, not abeam.
    for(const [x,y,depth,anchor,top] of [[2.19,3,-13.113,-11.56,3.66],[2.68,1.69,13.736,12.16,2.81]]){
     const sense=Math.sign(depth)
     for(const e of [-1,1]){
      const a=x+e*.38,b=x+e*.11,lip=anchor-e*sense*(sense>0?.38:.51)
      const face=depth-e*sense*.067
      box(X(a),top,lip,.169,.155,.285,steel)
      cable([[X(a),top,lip],[X(x+e*.28),y+.716,face-sense*.388],
       [X(b),y+.5,face+sense*.023],[X(b),y+.31,face],[X(b),y+.26,face-sense*.32]],.033,ochre,12)
     }
    }
    if(side===1){
     for(const sign of [-1,1]){
      const x=.655+sign*.118
      cable([[x+sign*.29,3.694,-12.545],[x+sign*.144,3.677,-13.412],
       [x,3.509,-13.793],[x,3.328,-13.82],[x,3.18,-13.521]],.035,ochre,12)
     }
    }
    // Vented engine casing below the wing. Sun hood, recessed louvre bank,
    // drain sill and two clamped auxiliary lines, clear of the doorway.
    const wall=X(3.761),v=.43
    box(wall,3.21,v,.108,.766,1.063,sky)
    box(X(3.822),3.21,v,.042,.69,.969,cast)
    for(let j=0;j<7;j++)box(X(3.866),2.922+.095*j,v,.104,.05,.926,steel)
    box(X(3.852),3.614,v,.235,.074,1.119,white)
    box(X(3.925),3.557,v,.048,.046,.92,0xffdc99,.48)
    for(let k=0;k<2;k++){
     const mz=1.083+k*.126
     rod([X(3.81),2.56,mz],[X(3.81),3.835,mz],.046,k?red:steel)
     for(const y of [2.6,3.31,3.814])box(X(3.795),y,mz,.22,.054,.129,chrome)
    }
   }
   if(id==='singleAsd'){
    // Retaining bands around the original cylindrical bow fender. The
    // outer profile and fore/aft rake were sampled independently per band.
    for(const [x,depth,bottom,top] of [[.44,-13.94,-13.8,3.71],[1.27,-13.69,-13.52,3.64],
      [2.05,-13.32,-13.06,3.57],[2.74,-12.76,-12.45,3.47],[3.29,-12.05,-11.72,3.35],
      [3.71,-11.17,-10.86,3.28],[4.08,-10.23,-9.93,3.18]]){
     const slope=x*.15,base=top-.644
     cable([[X(x-slope),top,depth+.89],[X(x-.118),top-.09,depth+.294],
       [X(x),base+.315,depth+.027],[X(x+.023),base+.023,depth-.028],
       [X(x-.038),base-.267,depth+.117],[X(x-.34),base-.428,bottom+.38]],.043,ochre,14)
    }
   }
   if(id==='twin'){
    // Lash the two shoulders of the deep stem block into the bow cheeks.
    for(const [x,front] of [[.28,-13.709],[.70,-13.487]]){
     cable([[X(x),3.52,-13.12],[X(x),3.727,front+.062],[X(x),3.62,front-.105],
       [X(x),3.29,front-.106],[X(x),2.52,front-.021],[X(x),1.688,front+.18],[X(x),1.54,front+.58]],.046,0xc69149,13)
    }
   }
   // Rubber gasket and metal cage around each stern lamp.
   const sx=sternX*side
   for(const a of [0,2.1,4.2])post(sx+.131*Math.sin(a),sternY+.219,sternZ+.131*Math.cos(a),.012,.235,chrome)
   // Cable glands, ribbed housing and protective brow over the halogen floods.
   const lx=X(id==='single'?1.71:1.97)
   box(lx,roof+.346,after+.062,.563,.043,.352,steel)
   for(let j=-2;j<=2;j++)box(lx+j*.089,roof+.185,after-.151,.034,.20,.087,cast)
   for(let j=-1;j<2;j++)box(lx+j*.131,roof+.184,after+.178,.013,.239,.013,sky)
   cable([[lx,roof+.109,after-.17],[lx+.135*side,roof-.13,after-.286],[lx,roof-.319,after-.02]],.029,rubber,9)
   // Raised hydraulic control on the winch. The spools and handles face aft.
   const xx=X(1.074)
   box(xx,bed+1.19,drumZ,.293,.206,.551,sea)
   for(let i=0;i<3;i++){
    const wz=drumZ-.151+i*.152
    post(xx,bed+1.315,wz,.066,.067,brass)
    rod([xx,bed+1.336,wz],[xx,bed+1.50,wz+.06],.021,chrome)
    post(xx,bed+1.503,wz+.061,.047,.066,i===2?red:cast)
   }
   rod([X(1.047),bed+.647,drumZ-.35],[X(1.392),bed+.647,drumZ-.35],.078,cast)
   wheel(X(1.413),bed+.647,drumZ-.35,.226)
   for(let j=0;j<2;j++){
    const dy=j*.108
    cable([[X(1.158),bed+1.21,drumZ-.217+dy],[X(1.358+dy),bed+1.14,drumZ-.453],
     [X(1.302+dy),bed+.729,drumZ-.665],[X(1.19+dy),bed+.186,drumZ-.68]],.031,rubber,10)
   }
  }
  // Compact anchor windlass. The two modern red/black bows already have
  // their own machinery. Keep their bitts and open working paths intact.
  if(id==='asd'){
   const f=-9.34,y=3.124,cy=y+.74
   box(0,y-.03,f,2.31,.328,1.704,cast)
   rod([-.643,cy,f],[.643,cy,f],.438,steel)
   for(let j=-6;j<=6;j++){
    const x=.088*j
    rod([x-.041,cy,f],[x+.041,cy,f],.473,j%3?rope:0xa48761)
   }
   for(const s of [-1,1]){
    const a=s*.718
    box(s*.82,y+.444,f,.28,.791,1.214,sea)
    rod([s*.582,cy,f],[s*.658,cy,f],.639,steel)
    rod([s*.85,cy,f],[s*1.066,cy,f],.296,sky)
    rod([s*1.052,cy,f],[s*1.174,cy,f],.138,brass)
    around(s*.656,cy,f,.595,0xe3b352,thruX)
    for(let j=0;j<6;j++){
     const t=j*Math.PI/3,dy=.376*Math.sin(t),dz=.376*Math.cos(t)
     rod([s*.655,cy+dy,f+dz],[a,cy+dy,f+dz],.038,chrome)
    }
    rod([s*1.144,3.356,-10.99],[s*.898,4.451,-11.06],.121,steel)
    post(s*1.144,3.433,-10.99,.214,.122,cast)
   }
   rod([-.95,4.45,-11.06],[.95,4.45,-11.06],.121,chrome)
  }else if(id==='single'){
   const y=2.33
   post(0,y,-9.16,.637,.294,cast)
   for(const [dy,r,h,c] of [[.246,.512,.212,steel],[.653,.358,.688,cast],[.977,.493,.178,steel],[1.103,.453,.112,brass]]){
    post(0,y+dy,-9.16,r,h,c)
   }
   for(let j=0;j<4;j++)around(0,y+.467+j*.085,-9.16,.38,rope,thruY)
  }
  // Parked parallel-link wipers. Keep both joints outside the glazing
  // and place the shoe along the local slope of each pane.
  function wiper(x,y,depth,length,lean,fall,angle=0){
   const point=(t,s=0,d=0)=>[x+s,y-t,depth+fall*t+angle*s-d]
   const v=lean*.46
   box(x,y,depth+.068,.205,.111,.162,steel)
   rod(point(0,0,-.04),point(0,0,.063),.045,chrome)
   for(const k of [-.026,.026])rod(point(0,k,.052),point(.59*length,v+k,.039),.015,cast)
   rod(point(.59*length,v,.04),point(.59*length,v,-.02),.034,steel)
   rod(point(.175*length,v,.012),point(.972*length,v,.015),.022,rubber)
   rod(point(.25*length,v,.032),point(.744*length,v,.031),.012,chrome)
  }
  if(id==='asd'){
   wiper(.39,7.04,-4.196,1.029,.297,.151)
   for(const s of [-1,1])wiper(1.648*s,7.02,-3.976,1.025,.31*s,.152,.247*s)
   // Exhaust air returns on the aft faces of both stacks.
   for(const s of [-1,1]){
    const x=2.31*s
    box(x,5.839,3.684,.786,1.02,.119,steel)
    box(x,5.839,3.755,.704,.946,.045,cast)
    for(let k=0;k<8;k++)box(x,5.456+k*.109,3.819,.66,.046,.092,sky)
    box(x,6.394,3.69,.867,.077,.341,white)
   }
  }else if(id==='singleAsd'){
   for(const a of [-1,1])wiper(.548*a,7.474,-5.335,1.251,.36*a,.347)
  }else if(id==='twin'){
   for(const x of [-1.583,-.782,0,.782,1.583])wiper(x+.202,6.69,-4.403,.632,.082,-.048)
  }else{
   for(const s of [-1,1])wiper(.523*s,8.319,-6.566,1.295,.34*s,.052,.156*s)
  }
  // Rescue buoy, four reflective splices, mounting clips and a loose grab line.
  function rescue(x,y,z,angle){
   const spin=new T.Quaternion().setFromAxisAngle(up,angle)
   const r=.343,t=Math.PI/2
   for(const [start,len,col,count] of [[-.168,.336,white,3],[.168,t-.336,0xdb421d,9]]){
    const seg=new T.TorusGeometry(r,.081,7,count,len)
    for(let i=0;i<4;i++){
     const rot=new T.Quaternion().setFromAxisAngle(new V(0,0,1),start+t*i)
     bake(seg,x,y,z,1,1,1,col,spin.clone().multiply(rot))
    }
    seg.dispose()
   }
   const loop=[]
   for(let i=0;i<=16;i++){
    const a=i*Math.PI/8,v=.427+.028*(1.-Math.cos(4*a))
    loop.push([x+Math.cos(a)*v*Math.cos(angle),y+Math.sin(a)*v,z-Math.sin(angle)*Math.cos(a)*v])
   }
   cable(loop,.016,rope,28)
   for(const a of [-1,1]){
    const width=a*.244
    box(x+width,y+.246,z-width*Math.sin(angle)+.114,.058,.17,.259,steel)
    box(x+width,y-.257,z-width*Math.sin(angle)+.114,.058,.17,.259,steel)
   }
  }
  if(id==='twin')rescue(-1.6,5.622,-5.404,0)
  if(id==='asd')rescue(-2.618,4.772,-6.255,.27)
  // Gear pedestal under the original rotating scanner, with an aft feed.
  post(0,mast-.207,z,.22,.296,white)
  post(0,mast-.041,z,.253,.066,steel)
  post(0,mast+.034,z,.145,.096,cast)
  for(let j=0;j<3;j++)post(0,mast-.133-j*.076,z,.223,.017,sky)
  cable([[0,mast-.183,z+.191],[0,mast-.692,z+.212],[0,mast-1.39,z+.136],[0,mast-1.49,z]],.032,cast,10)
  // Guarded ladder between mast brackets, above the wheelhouse roof.
  const stop=mast-1.82,base=Math.max(roof+.648,stop-2.33)
  if(stop>base+.68){
   rod([0,base-.04,z],[0,mast-1.52,z],.077,steel)
   for(const side of [-1,1]){
    const x=side*.209
    rod([x,base,z+.35],[x,stop,z+.35],.033,sky)
    for(const y of [base,stop])rod([x,y,z+.35],[0,y,z],.039,steel)
   }
   for(let y=base+.069;y<stop;y+=.298)rod([-.204,y,z+.35],[.204,y,z+.35],.025,chrome)
  }
 ring.dispose()
 }
 boxGeom.dispose();shaft.dispose()
 const g=new T.BufferGeometry()
 for(const [attr,array,stride] of [['position',pos,3],['color',rgb,3],['normal',normal,3],['lampPower',lit,1]])g.setAttribute(attr,new T.Float32BufferAttribute(array,stride))
 g.setIndex(index)
 const m=new T.MeshStandardMaterial({vertexColors:true,metalness:.36,roughness:.445,envMapIntensity:.55})
 // Reuse this material on the Blender deck fittings. Their existing baked
 // occlusion is carried in the vertex colours. No edits to the shared library.
 m.defaultAttributeValues={lampPower:[0]}
 m.customProgramCacheKey=()=>'tug-rig-v4'
 m.onBeforeCompile=shader=>{
  shader.uniforms.waterLook=u.waterLook
  shader.uniforms.rolled={value:steelSwatch()}
  shader.vertexShader='attribute float lampPower;varying float lensPower;varying vec3 working;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n lensPower=lampPower;working=position;')
  shader.fragmentShader='varying float lensPower;varying vec3 working; uniform vec4 waterLook;uniform sampler2D rolled;\n'+shader.fragmentShader
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec2 plateUV=vec2(working.z+working.x*.688,working.y-working.x*.49);
    vec4 mill=texture2D(rolled,plateUV*.64);
    float cut=smoothstep(.615,.887,mill.b*.43+mill.g*.38+mill.a*.48);
    float enamel=smoothstep(.17,.39,diffuseColor.r-diffuseColor.b);
    float gasket=1.-smoothstep(.016,.045,max(diffuseColor.g,diffuseColor.b));
    float fiber=1.-smoothstep(-1.1,-.46,lensPower);
    // The yard drum's axis lies along X. Preserve the spacing of each wrap
    // and fade its braided fibres into a softer line at distance.
    float drum=(1.-smoothstep(.697,.741,abs(working.x)))*step(.294,working.y)*step(working.y,1.25)
      *(1.-smoothstep(.011,.076,abs(length(working.yz-vec2(.76,0.))-.472)));
    float pitch=working.x*43.+working.y*9.1-working.z*8.23;
    float phase=mix(pitch,lensPower,fiber);
    float lay=sin(6.283185*phase)*(1.-smoothstep(.09,.47,fwidth(phase)));
    float ropePart=max(fiber,drum);
    diffuseColor.rgb*=.717+.174*mill.r+.351*mill.a+mill.b*.081;
    diffuseColor.rgb*=1.-.197*enamel;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.168,.094,.043),.52*cut*enamel);
    diffuseColor.rgb*=1.-(.173+.139*lay)*ropePart;
    // Grease beneath the gearbox and the inner walls of the cheek plates.
    float service=(1.-smoothstep(1.17,1.23,abs(working.x)))*(1.-smoothstep(.81,.86,abs(working.z)))
      *(1.-smoothstep(1.36,1.45,working.y));
    float axle=1.-smoothstep(.45,.731,abs(working.x));
    float grease=service*exp(-abs(working.y-.21)*6.2)*(.57+.25*axle);
    diffuseColor.rgb*=1.-.61*grease;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.031,.046,.058),.233*drum*(1.-axle));`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=mix(.344+.132*mill.r+.16*cut+.178*gasket,.813,ropePart);`)
   .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
    metalnessFactor=(1.-ropePart)*(.408-.211*enamel)*(1.-.88*gasket);`)
   .replace('#include <opaque_fragment>',`
    outgoingLight+=max(.0,lensPower)*diffuseColor.rgb*(.2+.8*waterLook.y);
    #include <opaque_fragment>`)
 }
 function bindHardware(){
  const group=vessel.getObjectByName('deck hardware')
  if(!group)return false
  for(const part of group.children){
   if(part.name==='winch'||part.name==='bitts'||part.name==='lifering'||part.name.startsWith('fittings_'))part.material=m
  }
  return true
 }
 if(!bindHardware())Seaport.data.then(ok=>{if(ok&&vessel.parent)bindHardware()})
 const rigging=new T.Mesh(g,m)
 rigging.name='Fitted deck and working lights'
 rigging.castShadow=lastTier===2;rigging.receiveShadow=true
 vessel.add(rigging)
}
// The existing halyard still controls the heading. Only the cloth flexes, so the
// hoist never moves from the mast. The simulation clock also pauses the folds.
function cloth(flag){
 if(!flag||flag.userData.woven)return
 flag.userData.woven=true
 const g=new T.PlaneGeometry(1,1,24,4),a=g.attributes
 for(let i=0;i<a.position.count;i++){
  const t=a.uv.getX(i)
  a.position.setXYZ(i,1.38*t,(a.uv.getY(i)-.5)*(.62-.37*t)-.099*t*t,0)
 }
 g.computeBoundingSphere();g.boundingSphere.radius+=.25
 const mat=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.93})
 mat.customProgramCacheKey=()=>'mariner-pennant'
 mat.onBeforeCompile=sh=>{
  sh.uniforms.tide=u.time
  sh.vertexShader='uniform float tide; varying vec2 mark;\n'+sh.vertexShader
   .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
    float s=uv.x;
    float phase=8.2*s+uv.y*.56-tide*6.8;
    objectNormal=normalize(vec3(-.64*cos(phase)*s,-.17*cos(phase)*s,1.));`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>
    mark=uv;
    transformed.z+=sin(phase)*s*.122;
    transformed.y+=.065*s*s*sin(phase*1.4);`)
  sh.fragmentShader='varying vec2 mark;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float ivory=step(.22,mark.x)*step(mark.x,.42);
    diffuseColor.rgb=mix(vec3(.75,.036,.009),vec3(.978,.852,.621),ivory);
    diffuseColor.rgb*=.84+.16*step(.053,min(mark.y,1.-mark.y));`)
 }
 flag.geometry=g;flag.material=mat
}
function detail(vessel){
 const h=vessel.children[0]
 if(!h?.isMesh||h.userData.done)return
 h.userData.done=true
 const id=vessel.userData.shipId
 const [deck,beam,roof,mast,z,after,low,high,fore,aft]={
  asd:[2.98,3.98,8.47,13.43,0,3.21,5.78,7.34,-4.57,1.56],
  singleAsd:[3.28,3.95,8.72,15.75,-.76,1.74,6.08,7.63,-5.43,.89],
  twin:[3.17,4.08,8.39,13.72,.12,1.14,5.94,6.77,-4.64,-.27],
  single:[3.06,4.22,10.76,18.98,-.71,2.71,6.93,8.34,-6.83,-.51]
 }[id]
 const lights=[]
 if(lastTier>0){
  rig(vessel,id,deck,beam,roof,mast,z,after,lights)
  const flag=vessel.getObjectByName('pennant')
  if(flag)cloth(flag)
  else Seaport.data.then(ok=>{if(ok&&vessel.parent)cloth(vessel.getObjectByName('pennant'))})
 }
 for(const i of [-1,1]){
  if(lastTier>0){
   lights.push([i*(id==='single'?1.71:1.97),roof+.19,after+.169,2.71,1,.782,.455,0])
   lights.push([i*1.39,mast-.94,z,1.74,i>0?.16:1,i>0?1:.11,i>0?.66:.052,3])
  }
  lights.push([i*beam,deck+.48,3.25,1.67,i>0?.16:1,i>0?1:.093,i>0?.62:.042,3])
 }
 sparkle(vessel,lights)
 const mat=h.material,base=mat.onBeforeCompile.bind(mat)
 mat.metalness=.54;mat.roughness=.72;mat.envMapIntensity=.548
 mat.normalScale?.set(.8,.8)
 const stamp=livery(),full=lastTier>0
 const family=lastTier===2?{asd:1,single:2,singleAsd:3,twin:4}[id]:0
 mat.customProgramCacheKey=()=>'harbour-paint-17-'+(full?'lit':'basic')+family
 mat.onBeforeCompile=(sh,r)=>{
  base(sh,r)
  for(const k of ['sunDir','solarTone','waterLook','skyTex'])sh.uniforms[k]=u[k]
  sh.uniforms.marking={value:stamp}
  sh.uniforms.patina={value:paint.oxidized||paint.quay}
  sh.uniforms.ferrous={value:paint['steel-n']||paint['apron-normal']}
  sh.uniforms.gritMap={value:paint['steel-r']||paint.apron}
  sh.uniforms.plating={value:steelSwatch()}
  sh.uniforms.dimensions={value:new T.Vector4(h.scale.x,h.position.y,h.position.z,id==='asd'?1:0)}
  sh.uniforms.service={value:new T.Vector2(...{asd:[7.4,1.87],singleAsd:[8.5,1.63],single:[8,2.24],twin:[8.1,1.75]}[id])}
  sh.uniforms.rangeGlass={value:new T.Vector4(low,high,fore,aft)}
  sh.vertexShader='varying vec3 deckSpace; varying float outerSide,deckUp;uniform vec4 dimensions;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   outerSide=-normal.z;deckUp=normal.y;
   deckSpace=vec3(-position.z,position.y,position.x)*dimensions.x+vec3(0.,dimensions.yz);`)
  sh.fragmentShader=skyCode+'\n#define TUG_FULL '+family+'\n'+(full?'#define RIG_GLASS\n':'')+`
  varying vec3 deckSpace;
  varying float outerSide,deckUp;
  uniform vec4 dimensions,rangeGlass;
  uniform vec2 service;
  uniform sampler2D marking,plating,patina,ferrous,gritMap;
  float dryBand(float value,float a,float b,float e){
   return smoothstep(a-e,a+e,value)*(1.-smoothstep(b-e,b+e,value));
  }
  `+sh.fragmentShader
  .replace('#include <color_fragment>',`#include <color_fragment>
    vec3 deckP=deckSpace;
    float h=deckP.y;
    float e=clamp(fwidth(h)*.65,.008,.145);
    float width=abs(deckP.x),side=sign(deckP.x);
    float lightness=dot(diffuseColor.rgb,vec3(.266,.615,.119));
    float lightPaint=smoothstep(.021,.135,lightness);
    float superstructure=smoothstep(2.56,3.25,h)*smoothstep(.116,.52,lightness);
    float hull=(1.-smoothstep(3.65,4.26,h))*smoothstep(1.7,2.83,max(width,abs(deckP.z)-9.06));
    float windows=dryBand(h,rangeGlass.x,rangeGlass.y,.079)
        *dryBand(deckP.z,rangeGlass.z,rangeGlass.w,.074)
        *(1.-smoothstep(.046,.188,lightness))*(1.-smoothstep(2.71,2.92,width));
    // Shaft seams, run-off and worn welds. Non-uniform paint fades below the rub rail.
    vec2 shipUV=vec2(deckP.z+.67*deckP.x,h);
    vec4 wear=texture2D(plating,shipUV*vec2(.153,.229));
    vec2 oxUV=vec2(shipUV.x+deckP.x*.296,shipUV.y-deckP.x*.123)*vec2(.174,.162);
    vec3 ferrousTint=texture2D(patina,oxUV).rgb;
    float gritBias=texture2D(gritMap,oxUV).r-.82;
    float grain=wear.b-.5+gritBias*.75;
    float streak=smoothstep(.56,.89,wear.r+grain*.13);
    float salt=wear.a*.66+wear.g*.34;
    float water=1.-smoothstep(.12,.92,h-.064*salt);
    float line=dryBand(h,.101,.275,e);
    float paintMask=hull*lightPaint*dimensions.w;
    float capLevel=2.48-.081*deckP.z+.011*max(deckP.z,0.)*max(deckP.z,0.);
    float bulwark=1.-smoothstep(capLevel-e,capLevel+e,h);
    vec3 navy=vec3(.011,.079,.119)*(.35+lightness*1.57);
    diffuseColor.rgb=mix(diffuseColor.rgb,navy,paintMask*bulwark);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.304,.051,.016),(1.-smoothstep(.08-e,.08+e,h))*.95);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.873,.461,.055),line*paintMask*.97);
    float razor=dryBand(h,capLevel-.106,capLevel-.032,e);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.92,.598,.185),razor*paintMask*.96);
    float stripe=dryBand(h,4.125,4.28,e)*dimensions.w*lightPaint;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.025,.129,.144),stripe);
    float rubber=(1.-lightPaint)*hull;
    float weld=min(abs(fract((h-.47)*.83)-.5),abs(fract(shipUV.x*.246)-.5));
    float blisters=1.-smoothstep(.005,.029,weld+e*.26);
    float rust=(.106*streak+.069*blisters)*lightPaint*hull;
    diffuseColor.rgb*=mix(.814,1.157,salt)+grain*.132-streak*.079-.119*blisters*hull;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.241,.047,.015),rust);
    diffuseColor.rgb*=1.+.236*superstructure;
    diffuseColor.rgb*=.675+.325*smoothstep(-.17,.73,h);
    // Weather collected by scuppers falls in the vessel's vertical plane.
    // Reproject across the transom, so drips never stretch around a corner.
    float ends=smoothstep(12.14,12.73,abs(deckP.z));
    float plateZ=ends>.5?deckP.x+sign(deckP.z)*7.19:deckP.z;
    float wall=1.-smoothstep(.52,.87,abs(deckUp));
    vec2 weatherUV=vec2(.5+(plateZ+(wear.a-.5)*.084)/28.,(.002+clamp(h,.0,9.52)*.076171875));
    vec3 trail=texture2D(marking,weatherUV).rgb;
    float runoff=wall*dryBand(h,.06,6.3,.28)*(1.-windows)*smoothstep(.0,.29,abs(ends-.5));
    float steelPlate=max(lightPaint,.54*dryBand(h,.11,1.12,.12));
    float corrode=clamp(trail.r*(.72+.68*wear.r+grain*.51),.0,1.);
    float deposit=clamp(trail.g*(.49+wear.a+.47*grain),.0,1.);
    float runoffWet=trail.b*runoff;
    float splash=dryBand(h,.22,.56+.21*wear.a,.23)*hull;
    float flake=clamp(.51*streak+.44*wear.b+.32*wear.g,0.,1.);
    float scab=runoff*steelPlate*clamp(corrode+.34*splash*smoothstep(.65,.94,flake),0.,1.)*(.81+.29*flake);
    vec3 oxide=mix(vec3(.399,.082,.017),vec3(.128,.028,.009),smoothstep(.48,.89,corrode));
    diffuseColor.rgb*=1.-.29*runoffWet;
    diffuseColor.rgb=mix(diffuseColor.rgb,oxide,scab*.89);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.58,.51,.358),runoff*deposit*.37*steelPlate);
    diffuseColor.rgb+=vec3(.023,.039,.038)*splash*(.26+flake);
    // Curled steel lip and recessed black throat where the wash leaves the deck.
    vec2 pipePos=vec2(deckP.z,h);
    float portDist=min(length(pipePos-vec2(-4.37,2.56)),length(pipePos-vec2(-1.08,2.41)));
    portDist=min(portDist,min(length(pipePos-vec2(4.87,2.02)),length(pipePos-vec2(8.16,2.03))));
    float flange=(1.-smoothstep(.102-e,.126+e,portDist))*wall*dimensions.w*smoothstep(3.82,4.13,width);
    vec3 throat=mix(vec3(.002,.005,.007),vec3(.188,.207,.195),smoothstep(.067-e,.082+e,portDist));
    diffuseColor.rgb=mix(diffuseColor.rgb,throat,flange);
    // Paint exposed to sunlight dries a little paler on the cabin sides.
    float cabinWall=superstructure*wall*(1.-windows);
    vec3 porcelain=vec3(.596,.63,.624)*(.46+.72*lightness);
    diffuseColor.rgb=mix(diffuseColor.rgb,porcelain,.33*cabinWall);
    // Thin anti-slip yellow edging and distance-filtered metre ticks.
    float tooth=fract((h-.29)*5.);
    float widthTick=mix(.089,.176,step(.6,fract((h-.29)*2.5)));
    float ticks=(1.-smoothstep(.092,.192,abs(tooth-.5)))*(1.-smoothstep(.04,.1,e));
    float station=dryBand(deckP.z,-10.96-widthTick,-10.96,e)*dryBand(h,.314,1.327,e);
    float datum=ticks*station*dimensions.w*wall;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.779,.738,.562),datum*.93);
    // Small brand on the forward shoulder, clear of the towing eyes.
    vec2 bowUv=vec2(.5-(deckP.z+10.24)*side/1.47,.5+(h-3.579)/.335);
    vec2 aftUv=vec2(.5+deckP.x/2.1,.5+(h-2.571)/.464);
    vec2 uvLogo=deckP.z>12.74?aftUv:bowUv;
    vec4 decal=texture2D(marking,vec2(.5*uvLogo.x,.75+.25*uvLogo.y));
    float stamp=decal.a*step(max(abs(uvLogo.x-.5),abs(uvLogo.y-.5)),.5)
         *dimensions.w*(deckP.z>12.74?1.:smoothstep(2.0,2.22,width)*smoothstep(-.22,.12,outerSide*side));
    diffuseColor.rgb=mix(diffuseColor.rgb,decal.rgb*.97,stamp);
    // Recesses under the wheelhouse and cap rail, backed by a dark rubber rubbing strake.
    float crevice=1.-.33*exp(-abs(h-capLevel+.24)*4.8)*hull;
    crevice*=1.-.25*dryBand(h,rangeGlass.x-.44,rangeGlass.x,.21)*(1.-smoothstep(2.7,3.2,width));
    // Local ambient occlusion at the wheelhouse root, roof edge, rail sockets
    // and the footprint of the raised aft winch. All distances are in metres.
    float roofY=rangeGlass.y+.16;
    float bridge=dryBand(deckP.z,rangeGlass.z-.28,rangeGlass.w+.28,.34)*(1.-smoothstep(2.42,3.09,width));
    crevice*=1.-bridge*.33*exp(-abs(h-roofY+.13)*4.5);
    crevice*=1.-bridge*.39*exp(-abs(h-rangeGlass.x+.39)*5.4);
    float rootShade=dryBand(deckP.z,-6.5,4.94,.57)*dimensions.w;
    crevice*=1.-rootShade*.33*dryBand(width,2.96,3.98,.18)*exp(-4.1*abs(h-4.14));
    vec2 underWinch=max(vec2(0.),vec2(width,abs(deckP.z-service.x))-vec2(1.36,.873));
    crevice*=1.-.52*exp(-length(underWinch)*4.)*dryBand(h,service.y-.67,service.y+.125,.19);
    float scuffs=smoothstep(.34,.79,wear.g+.32*wear.r);
    diffuseColor.rgb+=rubber*vec3(.011,.016,.021)*(.2+.71*scuffs);
    float tread=0.,chalk=0.,grip=0.;
    #if TUG_FULL>0
     // Grooves are evaluated on the original moulded rubber. Fit them in
     // hull space and fade wavelengths smaller than the pixel footprint.
     if(h<4.6&&rubber>.05){
      vec2 local=vec2(0.,5.);
      float radius=1.;
      #if TUG_FULL==1
       radius=.641;
       if(deckP.z< -12.13)local=vec2(width-(width<1.5?(deckP.x>0.?.658:7.):2.19),h-3.);
       else if(deckP.z>12.72)local=vec2(width-2.68,h-1.69);
       else {
        vec2 c=deckP.z< -10.4?vec2(-11.43,2.67):deckP.z< -7.45?vec2(-9.22,2.21):
         deckP.z< -3.85?vec2(-5.76,1.61):deckP.z<-.35?vec2(-2.09,1.13):
         deckP.z<3.4?vec2(1.65,.84):deckP.z<6.9?vec2(5.26,.81):
         deckP.z<10.1?vec2(8.45,1.15):vec2(11.9,1.6);
        local=vec2(deckP.z,h)-c;
       }
      #elif TUG_FULL==2
       radius=deckP.z>7.?1.05:1.19;
       local=vec2(deckP.z,h)-(deckP.z< -6.?vec2(-8.22,2.35):deckP.z< -1.2?
        vec2(-3.41,2.05):deckP.z<5.?vec2(.95,1.77):vec2(10.99,1.78));
      #else
       // Vertical grooves on the lower compression blocks of the rubber stem.
       float ribs=abs(fract((width-deckP.z*.88)*3.8)-.5);
       tread=(1.-smoothstep(.057,.114,ribs))*dryBand(h,.97,2.45,.091)
         *(1.-smoothstep(-11.75,-10.72,deckP.z));
      #endif
      #if TUG_FULL<=2
       float dist=length(local)/radius;
       float shoulder=dryBand(dist,.431,1.044,.044);
       float seam=abs(fract(dist*9.)-.5);
       float block=abs(fract(atan(local.y,local.x+.00001)*5.729578+dist*1.53)-.5);
       tread=shoulder*max((1.-smoothstep(.078,.198,block))*smoothstep(.793,.92,dist),
        (1.-smoothstep(.038,.102,seam))*.71);
       chalk=shoulder*dryBand(dist,.642,.915,.058)*(.42+scuffs*.58);
      #endif
      grip=rubber*(1.-smoothstep(.039,.121,e));
      tread*=grip;chalk*=grip;
      diffuseColor.rgb+=vec3(.043,.044,.041)*chalk;
      diffuseColor.rgb*=1.-.71*tread;
      diffuseColor.rgb+=vec3(.047,.052,.054)*smoothstep(.706,.85,wear.g*.59+grain*.33+.236*wear.a)*rubber;
     }
     // Paint bloom and highlights along the lips of exposed steel.
     float polished=wall*hull*lightPaint*dryBand(h,capLevel-.065,capLevel,.032);
     diffuseColor.rgb+=polished*vec3(.125,.092,.061)*(.36+wear.g);
    #endif
    diffuseColor.rgb*=crevice;
    #ifdef RIG_GLASS
      float oxidation=smoothstep(.55,.81,ferrousTint.r+streak*.13+.094*blisters);
      float chip=smoothstep(.09,.42,lightPaint)*hull*oxidation*(1.-windows);
      diffuseColor.rgb*=clamp(1.+(ferrousTint.r-.42)*(.31+hull*.39),.78,1.18);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.31,.072,.019),.264*chip);
    #endif`)
  .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor*.82+.16*(salt-.5)+grain*.07,.246,.79);
    roughnessFactor=mix(roughnessFactor,.693,rubber)*(1.-.48*water);
    roughnessFactor=mix(roughnessFactor,.147,windows)+.108*tread-.151*chalk;
    roughnessFactor=clamp(roughnessFactor+.16*scab-.14*runoffWet,.139,.83);`)
  .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    #ifdef RIG_GLASS
     vec3 flakes=texture2D(ferrous,oxUV).rgb-.5;
     #if TUG_FULL>0
      normal=normalize(normal+vec3(dFdx(tread),dFdy(tread),0.)*.291);
     #endif
     vec3 scratch=vec3(flakes.r,flakes.g*2.2,flakes.r*.36);
     normal=normalize(normal+mat3(viewMatrix)*scratch*(.048+.057*hull+.179*scab)*(1.-.96*windows));
     roughnessFactor=clamp(roughnessFactor+gritBias*.54*(1.-windows),.119,.91);
    #endif`)
  .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
    metalnessFactor=mix(clamp(metalnessFactor,.085,.45),.28,windows)*(1.-.83*rubber);`)
  .replace('#include <opaque_fragment>',`
    vec3 V=normalize(vViewPosition);
    vec3 reflectDir=inverseTransformDirection(reflect(-V,normal),viewMatrix);
    float grazing=pow(1.-clamp(dot(V,normal),0.,1.),3.);
    float catchSun=max(0.,dot(reflectDir,sunDir));
    float highlight=pow(catchSun,82.);
    float night=1.-smoothstep(.034,.086,sunDir.y);
    vec3 mirrored=mix(vec3(.013,.055,.074),vec3(.167,.342,.53),smoothstep(.0,.35,reflectDir.y));
    mirrored+=solarTone*(.46*pow(catchSun,10.)+1.65*highlight);
    mirrored*=1.-night*.79;
    if(windows>.012){
     vec3 glassView=mirrored;
     #ifdef RIG_GLASS
      vec3 skyLight=atmosphere(reflectDir);
      vec3 seaLight=mix(vec3(.009,.044,.062),vec3(.054,.129,.165),smoothstep(-.14,.017,reflectDir.y));
      glassView=mix(seaLight*(1.-.83*night),skyLight*skyLight,smoothstep(-.057,.075,reflectDir.y));
     #endif
     // A second, shallow reflection runs along the lower edge of the
     // laminated panes. Restrict the expensive panorama read to actual glass.
     float level=clamp((h-rangeGlass.x)/(rangeGlass.y-rangeGlass.x),0.,1.);
     float sill=exp(-abs(level-.111)*31.);
     float bar=exp(-abs(level-.863)*24.);
     float upper=smoothstep(.43,.944,level);
     vec3 transom=vec3(.016,.046,.066)*(.74+1.02*level+.39*sill)*(1.-.83*night);
     float edge=exp(-abs(level-.706)*32.);
     float fusion=.5+.5*sin(deckP.z*9.18+deckP.x*7.63);
     float reflection=pow(max(0.,dot(reflectDir,normalize(sunDir+vec3(.04,.13,-.21)))),13.);
     vec3 litCabin=vec3(.914,.422,.113)*(.021+.141*waterLook.y+.56*night)
        *(.07+.41*upper+bar*1.3);
     vec3 lens=transom+glassView*vec3(.43,.672,.83)*(.448+.748*grazing);
     lens+=litCabin*(1.-.61*grazing)+vec3(.084,.146,.17)*sill*(1.-night);
     lens+=vec3(.129,.266,.312)*reflection*(.36+fusion*.62)*(1.-night);
     lens+=vec3(.187,.33,.364)*(.067+.157*edge)*(.46+fusion*.49)*(1.-night);
     lens*=.919+.093*wear.a+.018*grain;
     outgoingLight=mix(outgoingLight,lens,.926*windows);
    }
    outgoingLight+=mirrored*(.036+.242*grazing)*(.14+.86*lightPaint);
    outgoingLight+=solarTone*highlight*(.23+.45*water)*(1.-.86*rubber)*(1.-.85*night);
    outgoingLight+=vec3(.008,.032,.047)*(.19+.81*lightPaint)*max(.0,1.-.15*h)*smoothstep(0.,.69,h);
    outgoingLight+=decal.rgb*stamp*.124;
    outgoingLight*=.67+.33*crevice;
    outgoingLight*=1.-.76*flange*(1.-smoothstep(.05,.084,portDist));
    outgoingLight+=vec3(.019,.053,.074)*rubber*grazing*(1.-.85*night);
    outgoingLight*=1.-.27*tread;
    #include <opaque_fragment>`)
 }
 mat.needsUpdate=true
}


 let hasModels=false
 function update(l){
  surfaces()
  const loaded=!!window.Seaport?.stats.kit
  if(level!==l||kit?.parent!==world||hasModels!==loaded){
   if(kit?.parent===world){world.remove(kit);disposeTree(kit)}
   setup(l);hasModels=loaded
  }
  if(hero!==player&&player.userData.meshy){hero=player;detail(player)}
  sky.visible=activeCamera===camera
  const atHome=home.open,id=l.stageNo||1,ph=atHome?0:(id-1)%6
  const evening=!atHome&&ph===5
  changeSky(lastTier<2||atHome||typeof createImageBitmap==='undefined'?1:ph===1||ph===3?2:ph===5?3:1)
  const alt=atHome?.191:[.108,.273,.196,.384,.118,.018][ph]
  const a=atHome?2.086:-(l.spawn?.h||0)+[.333,-.364,.408,-.315,.451,-.429][ph]
  warm=atHome?.92:[1,.38,.75,.085,1,.96][ph]
  solar.set(-Math.sin(a),alt,-Math.cos(a)).normalize()
  tone.set(1.,.918-.275*warm,.83-.528*warm)
  // Resolve headway through the water. Aft motion reverses the pressure wave.
  profile.y=warm;profile.w=performance.now()*.001
  profile.z=atHome?0:(s.vx-(s.current?.vx||0))*Math.sin(s.h)-(s.vy-(s.current?.vy||0))*Math.cos(s.h)
  scene.background.setHex(cameraView==='bridge'?0x142e3a:0xadc7d0)
  u.time.value=Ocean.time
  u.shadowSpace.value.copy(sun.shadow.matrix);u.sunDepth.value=sun.shadow.map?.texture||null
  u.hasDepth.value=lastTier>0&&sun.shadow.map?1:0
  const centre=sun.target.position
  centre.copy(player.position)
  sun.position.copy(centre).addScaledVector(solar,294)
  sun.color.setRGB(1,.94-.34*warm,.843-.517*warm)
  sun.intensity=atHome?5.4:3.78+warm*1.69
  hemi.color.setHex(0xc1ddff);hemi.groundColor.setHex(0x52707d)
  hemi.intensity=atHome?.938:.93-warm*.342
  renderer.toneMappingExposure=atHome?1.055:1.015
  scene.fog.color.setRGB(.432+.128*warm,.565-.097*warm,.669-.207*warm)
  scene.fog.density=activeCamera===camera?(atHome?.0022:.00145):0
  if(keyFill)keyFill.intensity=evening?.087:.19
  if(evening){
   sun.intensity=.74;sun.color.setRGB(1,.467,.255)
   hemi.color.copy(blueShift);hemi.groundColor.setHex(0x324771);hemi.intensity=.57
   scene.fog.color.setRGB(.07,.146,.267);scene.fog.density=activeCamera===camera?.00193:0
   renderer.toneMappingExposure=.94
   tone.set(.962,.438,.22)
  }
  const rear=s.vesselType==='single'?3.2:4.1
  const beam=lastTier===0?0:evening?1:atHome?.32:.074
  deckWash[0].position.set(0,7.81,rear+.88).applyQuaternion(player.quaternion).add(player.position)
  deckWash[1].position.set(0,5.64,-8.72).applyQuaternion(player.quaternion).add(player.position)
  deckWash[0].intensity=beam*62;deckWash[1].intensity=beam*22
  mist(atHome);reflections()
 }
 return {paint,get ready(){return ready},data,concrete,update}
})()




;// World-space water memories. Rust solves pressure / momentum on a 1 m grid.
// Two finer semi-Lagrangian passes retain jet momentum, wake vorticity,
// separate propeller and breaking-wave tracers, height and submerged air.
// Unlike a ship decal, the previous frame stays in harbour coordinates.
window.Hydro=(()=>{
 const T=THREE,u=water.material.uniforms,N=88,P=160,halves={
  asd:[0,0,0,145,250,302,340,371,394,414,428,438,446,451,453,451,447,442,436,427,415,404,392,377,361,340,306,30,0],
  singleAsd:[0,93,192,243,285,320,349,374,394,409,421,430,435,438,440,440,439,438,435,431,425,418,411,403,393,384,372,368,0],
  single:[0,0,0,92,193,264,315,350,376,393,405,411,413,413,408,403,396,390,383,375,365,354,342,329,313,292,267,193,0],
  twin:[0,0,64,130,185,234,271,298,323,347,369,388,401,410,419,417,411,404,395,389,378,367,353,340,326,309,281,195,0]
 }
 const ends={asd:[-11.74,13.01],singleAsd:[-13.39,13.92],single:[-11.78,13.32],twin:[-12.93,13.21]}
 const buffer=new Float32Array(4*N*N),target=new Float32Array(buffer.length)
 const linear=renderer.extensions.has('OES_texture_float_linear')
 const map=new T.DataTexture(buffer,N,N,T.RGBAFormat,T.FloatType)
 map.minFilter=map.magFilter=linear?T.LinearFilter:T.NearestFilter
 map.needsUpdate=true
 const historyAnchor=new T.Vector2()
 const table=new Float32Array(29)
 for(const [name,file] of [['breaker','foam'],['bubbles','foam-relief']]){
   const tex=new T.TextureLoader().load('material/'+file+'.jpg')
   tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4
   u[name]={value:tex}
 }
 const film=new T.TextureLoader().load('material/aeration.png')
 film.wrapS=film.wrapT=T.RepeatWrapping;film.anisotropy=4
 u.aeration={value:film};u.momentum={value:null}
 const traffic=new Float32Array(13*4),lengths=new Float32Array(13*4)
 const field={zeroVelocity:{value:.5},oldFlow:{value:null},tide:{value:new T.Vector2()},motionTex:u.momentum,ridge:{value:null},nearCount:{value:0},nearShips:{value:traffic},nearSizes:{value:lengths},liquid:{value:map},centre:{value:new T.Vector2()},oldCentre:{value:new T.Vector2()},
  band:{value:table},tips:{value:new T.Vector2()},hull:{value:new T.Vector4()},flow:{value:new T.Vector4()},
  inputA:{value:new T.Vector4()},inputB:{value:new T.Vector4()},jets:{value:new T.Vector2()},
  hydroOrigin:{value:new T.Vector2()},clock:{value:new T.Vector4()},oldWake:{value:null},grit:u.grain,quay:u.shore,limits:u.extent}
 u.zeroVelocity=field.zeroVelocity;u.localCurrent=field.liquid;u.currentOrigin=field.hydroOrigin
 let a,b,flowA,flowB,pixels=0,who,last=-1,tick=-1,lastType='',mem,cx=0,cz=0
 const quad=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,2)
 const pass=new T.ShaderMaterial({depthWrite:false,depthTest:false,toneMapped:false,uniforms:field,
  vertexShader:'varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`// Fine surface solver in harbour coordinates, 0.20 m cells at high quality.
// Air from plunging crests and propeller bubbles have different residence
// times. Store their separate surface fractions, signed wave height, and
// submerged air. Velocities and turbulent strain come from drift.glsl.
varying vec2 uv0;
uniform float zeroVelocity;
uniform sampler2D liquid,motionTex,oldWake,grit,quay,ridge;
uniform vec4 limits,clock,hull,flow;
uniform vec2 oldCentre,centre,hydroOrigin,tips,tide;
uniform float band[29];
uniform int nearCount;
uniform vec4 nearShips[13],nearSizes[13];
float sq(float x){return x*x;}
float beam(float z){
 float j=clamp(z+14.,0.,27.999);
 return mix(band[int(j)],band[int(j)+1],fract(j));
}
float integrate(float value,float source,float loss,float dt){
 return 1.-(1.-value*exp(-dt*loss))*exp(-dt*max(.0,source));
}
void main(){
 float t=clock.y,dt=clock.x;
 vec2 q=centre+160.*(uv0-.5),d=q-hull.xy;
 float nearDistance=max(abs(d.x),abs(d.y));
 float clip=1.-smoothstep(.417,.496,max(abs(uv0.x-.5),abs(uv0.y-.5)));
 vec4 grid=texture2D(liquid,(q-hydroOrigin+.5)/88.+.5)*(1.-smoothstep(36.,43.,nearDistance));
 vec4 pulse=texture2D(motionTex,uv0);
 vec2 stream=(pulse.rg-zeroVelocity)*24.;
 vec3 wall=vec3(0.);
 if(limits.z>0.)wall=texture2D(quay,(q-limits.xy)*limits.zw).rgb;
 vec2 curl=texture2D(grit,(q*.232+vec2(-.119,.137)*t)/256.).rg-.5;
 vec2 island=texture2D(grit,(q*.52+curl*1.43+vec2(.174,-.22)*t)/256.).ba-.5;
 vec2 tear=texture2D(grit,(q*1.81+island*1.53+vec2(.41,.175)*t)/256.).rg-.5;
 float burst=curl.y*.74+island.x*.87+tear.y*.61;
 vec2 twist=vec2(curl.y-island.x,curl.x+island.y)+tear*.49;
 // The Rust packet solver retains old paths including bank reflections.
 // Break the highest part of each individual group, leaving the intervening
 // trough, transverse waves and small secondary crests clear.
 vec2 scatter=curl*.71+island*.44+tear*.15;
 vec3 rays=texture2D(ridge,uv0+scatter/160.).rgb;
 float swell=rays.r-rays.g;
 float steep=smoothstep(.026,.213,rays.b*(1.+.41*burst));
 float plunge=smoothstep(.11,.41,rays.b+.037*burst)*smoothstep(-.005,.19,swell);
 float crest=steep*(.706+.304*plunge);
 float elevation=grid.x+swell*(1.+.091*burst);
 float rupture=crest*max(.0,1.+1.14*burst+.64*tear.x);
 float crestRate=rupture*2.18;
 float bubbles=.056*grid.a+rupture*1.99;
 vec2 impulse=vec2(0.);
 // Run-up and entrainment on compressed wall faces; the reflected wave
 // itself has already changed sign of normal velocity in the solvers.
 float runup=smoothstep(.047,.32,abs(elevation)+.119*length(grid.yz))*wall.r;
 crestRate+=runup*max(.0,2.06+2.65*island.x);
 bubbles+=runup*.97;
 if(nearDistance<21.){
  mat2 rot=mat2(hull.z,hull.w,-hull.w,hull.z);
  vec2 p=d*rot;
  float z=p.y,side=sign(p.x);
  float edge=abs(p.x)-beam(z),end=abs(z-clamp(z,tips.x,tips.y));
  float rim=end>.001?length(vec2(max(0.,edge),end)):edge;
  float gradient=.5*(beam(z+1.)-beam(z-1.));
  vec2 local=flow.xy+flow.z*vec2(-z,p.x);
  float incidence=dot(local,normalize(vec2(side,-gradient)));
  float strike=smoothstep(.13,4.81,incidence);
  float speed=smoothstep(.19,5.94,abs(flow.y));
  float leading=flow.y<.0?z-tips.x:tips.y-z;
  float stem=exp(-sq(max(-leading,.0))*.93-sq((leading-1.)*.212));
  float contact=exp(-sq((rim-.225)*1.03)-end*1.02);
  float pile=contact*(.33*strike+.23*speed*stem+.17*flow.w*stem);
  elevation+=pile*(1.+.22*burst)-speed*.083*exp(-sq(rim-1.18)-end);
  float shoulder=exp(-sq((rim-.79)*.91)-end*1.36);
  float sheet=contact*(strike*4.53+(speed*4.86+flow.w*3.22)*stem+.29*speed);
  sheet+=shoulder*(strike*1.77+speed*stem*2.13);
  crestRate+=sheet*max(.0,.83+1.16*burst);
  bubbles+=sheet*.8;
  impulse=rot*vec2(side*pile*6.84,-.17*local.y*contact);
 }
 // Compact hull and propeller disks for passing boats. The barge and all
 // moving craft also create independent diverging packets in the Rust pool.
 for(int i=0;i<13;i++){
  if(i>=nearCount)break;
  vec4 craft=nearShips[i],dim=nearSizes[i];
  vec2 delta=q-craft.xy;
  if(dot(delta,delta)>sq(dim.y+8.))continue;
  mat2 rot=mat2(craft.z,craft.w,-craft.w,craft.z);
  vec2 local=delta*rot;
  float signWay=dim.w>.0?-1.:1.;
  float u=smoothstep(.15,3.68,abs(dim.w));
  float aft=local.y*signWay,entry=aft+dim.y,leave=aft-dim.y;
  float side=sign(local.x),width=dim.x*mix(.18,.95,smoothstep(.0,.67,entry/dim.y));
  float rim=exp(-sq((abs(local.x)-width)/(.43+.073*width)))*smoothstep(-.36,.29,entry)*(1.-smoothstep(.0,.83,leave));
  float roll=rim*(u*exp(-max(0.,entry)*.38)+smoothstep(.12,2.04,side*dim.z));
  float race=smoothstep(-1.1,.0,leave)*(1.-smoothstep(.71,5.6,leave))*u*exp(-sq((local.x+.32*burst)/(.44+.182*dim.x)));
  elevation+=roll*.19+race*(.08*burst-.031);
  crestRate+=roll*max(.1,2.64+2.14*burst);
  bubbles+=roll+race;
  pulse.b+=race*.67;
  impulse+=rot*vec2(side*1.91*roll,signWay*race*2.54);
 }
 float power=pulse.b;
 elevation+=power*(.087*burst+.082*tear.x-.048);
 float release=power*max(.18,7.93+2.35*burst+2.17*tear.y);
 bubbles+=power*3.71;
 vec2 vel=tide+stream+.46*grid.yz+impulse+twist*(.275+.64*pulse.w+.86*crest);
 vel*=1.-smoothstep(.22,.87,max(wall.r,wall.b));
 vec2 dep=.5+(q-oldCentre-vel*dt)/160.;
 vec4 old=texture2D(oldWake,dep)*clock.z;
 old*=1.-smoothstep(.465,.496,max(abs(dep.x-.5),abs(dep.y-.5)));
 // Bursting films drain much sooner than the lingering propeller trail.
 // Dissipation is in inverse seconds, independent of the render cadence.
 float lace=integrate(old.r,crestRate,.563+.26*tear.x,dt);
 // A semi-Lagrangian lookup alone thins both colliding streams.
 // Approximate the compression term -c div(u) with a slope-limited
 // divergence and a void fraction so concentration stays in [0,1].
 vec2 dc=vec2(clock.w,0.);
 float divergence=(texture2D(motionTex,uv0+dc).x-texture2D(motionTex,uv0-dc).x
    +texture2D(motionTex,uv0+dc.yx).y-texture2D(motionTex,uv0-dc.yx).y)*24./(320.*clock.w);
 float confluence=old.g*min(1.34,max(0.,-divergence))*.785;
 float jet=integrate(old.g,release+confluence,.072+.041*island.y,dt);
 float air=integrate(old.a,bubbles+.72*confluence,.246+.083*island.x,dt);
 lace=max(lace,min(1.,rupture*.53));
 gl_FragColor=vec4(lace*clip,jet*clip,.5+.45*clamp(elevation,-.95,1.06)*clip,air*clip);
}
`})
 const currentPass=new T.ShaderMaterial({depthWrite:false,depthTest:false,toneMapped:false,uniforms:field,vertexShader:pass.vertexShader,fragmentShader:`// Velocity of foamy surface water relative to the tidal current.
// RG = 2-D velocity, B = new entrainment at a disk, A = retained shear.
// The propeller stream is deposited close to the hub. Outside this region
// there is NO source term: turning the propeller cannot rotate old water.
varying vec2 uv0;
uniform float zeroVelocity;
uniform sampler2D liquid,grit,quay,oldFlow;
uniform vec4 limits,clock,hull,flow,inputA,inputB;
uniform vec2 oldCentre,centre,hydroOrigin,jets,tide;
float sq(float a){return a*a;}
vec4 ribbon(vec2 p,vec4 axis,float power,float time){
 vec2 at=p-axis.xy;
 float lengthwise=dot(at,axis.zw);
 if(power<.002||lengthwise<.32||lengthwise>8.86)return vec4(0.);
 vec2 tangent=vec2(-axis.w,axis.z);
 float travel=lengthwise-6.3*time;
 float align=smoothstep(.62,.98,abs(axis.w))*smoothstep(.35,3.3,-axis.w*flow.y);
 float inward=align*axis.x*axis.w;
 // Partial entrainment towards the low-pressure transom between twin screws.
 float deflection=.107*inward*max(0.,lengthwise-1.5);
 float width=.378+.061*lengthwise;
 float across=dot(at,tangent)-deflection;
 vec2 roll=texture2D(grit,vec2(.59*travel+.91*axis.x,.66*across)/256.).gb-.5;
 float x=(across+.21*roll.x+.084*sin(travel*1.9+axis.x))/width;
 float reach=smoothstep(.32,2.76,lengthwise)*(1.-smoothstep(5.68,8.86,lengthwise));
 float mainJet=exp(-1.21*x*x);
 float split=exp(-sq((x-.397*inward)*1.36));
 float core=reach*(mainJet+.68*split);
 float energy=power*core;
 float twist=.47*sin(travel*1.81+1.2*x)+1.05*roll.x;
 vec2 direction=(axis.zw*(7.74+.84*roll.y)+tangent*(1.13*inward+.68*x+twist));
 return vec4(direction*sqrt(power)*core,energy,energy*max(.14,.96+.57*roll.y+.22*sin(travel*2.18-2.*x)));
}
vec2 previous(vec2 uv){return (texture2D(oldFlow,uv).xy-zeroVelocity)*24.;}
void main(){
 float t=clock.y,dt=clock.x;
 vec2 pos=centre+160.*(uv0-.5);
 vec2 d=pos-hull.xy;
 float far=max(abs(d.x),abs(d.y));
 mat2 rot=mat2(hull.z,hull.w,-hull.w,hull.z);
 vec2 p=d*rot;
 vec2 start=.5+(pos-oldCentre)/160.;
 vec2 v=previous(start)*clock.z;
 vec2 dep=start-(v+tide)*(dt/160.);
 vec4 carried=texture2D(oldFlow,dep);
 float valid=clock.z*(1.-smoothstep(.465,.497,max(abs(dep.x-.5),abs(dep.y-.5))));
 v=(carried.xy-zeroVelocity)*24.*valid;
 // Counter-rotating shear, measured from the previous momentum field.
 vec2 off=vec2(clock.w,.0);
 vec2 left=previous(dep-off),right=previous(dep+off);
 vec2 down=previous(dep-off.yx),up=previous(dep+off.yx);
 float curl=abs((right.y-left.y)-(up.x-down.x))/(320.*clock.w);
 vec2 nearFlow=texture2D(liquid,.5+(pos-hydroOrigin+.5)/88.).yz*(1.-smoothstep(36.,43.,far));
 float shear=max(carried.w*valid*exp(-dt*.61),smoothstep(.06,2.9,curl*valid)*.87);
 vec2 eddy=texture2D(grit,(pos*.324+vec2(.19,-.15)*t)/256.).rg-.5;
 vec2 lobes=texture2D(grit,(pos*.84+eddy*1.93+vec2(.27,.19)*t)/256.).ba-.5;
 vec2 swirl=vec2(eddy.y+lobes.x,lobes.y-eddy.x);
 vec2 smoothed=(left+right+down+up)*.25;
 v+=clamp(dt*.054/sq(160.*clock.w),0.,.29)*(smoothed-v)*valid;
 v*=exp(-dt*(.29+.022*length(v)));
 v+=dt*(nearFlow*.88+swirl*shear*1.42);
 float jet=0.;
 if(far<23.){
  vec4 injection=ribbon(p,inputA,jets.x,t)+ribbon(p,inputB,jets.y,t);
  jet=injection.w;
  float thrust=min(1.,injection.z);
  shear=max(shear,thrust);
  v=mix(v,rot*injection.xy,1.-exp(-43.*dt*sqrt(thrust)));
 }
 vec3 wall=vec3(0.);
 if(limits.z>0.)wall=texture2D(quay,(pos-limits.xy)*limits.zw).rgb;
 float free=1.-smoothstep(.16,.79,max(wall.b,wall.r));
 v*=free;
 gl_FragColor=vec4(clamp(v/24.+zeroVelocity,.0,1.),jet*free,shear*free);
}
`})
 const panel=new T.Mesh(new T.PlaneGeometry(2,2),pass);panel.frustumCulled=false;quad.add(panel)
 // World-space elevation stamps generated in Rust. Reconstruct the signed
// height by additive blending BEFORE the surface pass. No screen-space V.
function makeRays(){
 const scene=new T.Scene(),g=new T.InstancedBufferGeometry()
 scene.background=new T.Color(0)
 const verts=new Float32Array([-1,-1,0,1,-1,0,-1,1,0,1,1,0])
 g.setAttribute('position',new T.BufferAttribute(verts,3));g.setIndex([0,1,2,2,1,3])
 const data=new T.InstancedInterleavedBuffer(new Float32Array((4096+CoopPeerWake.capacity)*12),12,1)
 data.setUsage(T.DynamicDrawUsage)
 for(const [key,off] of [['ray',0],['fit',4],['history',8]])g.setAttribute(key,new T.InterleavedBufferAttribute(data,4,off))
 const material=new T.ShaderMaterial({
  transparent:true,blending:T.AdditiveBlending,depthTest:false,depthWrite:false,toneMapped:false,side:T.DoubleSide,forceSinglePass:true,
  uniforms:{anchor:field.centre},
  vertexShader:`
  attribute vec4 ray,fit,history;
  uniform vec2 anchor;
  varying vec4 profile;
  varying vec3 meta;
  void main(){
    // Ray normal points outwards. Spread the troughs to the inside.
    float transverse=history.y;
    vec2 xy=position.xy;
    xy.x=mix(-1.5+3.7*xy.x,xy.x,transverse)+fit.w;
    vec2 q=ray.xy+ray.zw*(xy.x*fit.y)+vec2(-ray.w,ray.z)*(xy.y*fit.z);
    gl_Position=vec4((q-anchor)/80.,0.,1.);
    profile=vec4(xy.x-fit.w,xy.y,fit.x,history.x);
    meta=history.yzw;
  }`,
  fragmentShader:`
  varying vec4 profile;
  varying vec3 meta;
  float kernel(float x){float v=max(0.,1.-x*x);return v*v;}
  void main(){
    float x=profile.x;
    float mainLobe=kernel(x),negative=.59*kernel((x+1.25)*.84)+.31*kernel((x-1.22)*.95);
    float train=kernel((x+2.52)*1.12)-.55*kernel((x+3.7)*1.04);
    float base=kernel(profile.y)*profile.z;
    float h=base*mix(mainLobe-negative+profile.w*train,mainLobe,meta.x);
    float spill=base*(mainLobe+.078*profile.w*max(0.,train))*(1.-meta.x)*exp(-.033*meta.y);
    gl_FragColor=vec4(max(h,0.),max(-h,0.),max(0.,spill),1.);
  }`
 })
 const mesh=new T.Mesh(g,material);mesh.frustumCulled=false;scene.add(mesh)
 let mem,rt,core
 const peerWaves=CoopPeerWake.create()
 return {
  reset(size,type){
   rt?.dispose();rt=new T.WebGLRenderTarget(size,size,{type,depthBuffer:false})
   field.ridge.value=rt.texture
  },
  release(){rt?.dispose();rt=null;field.ridge.value=null},
  draw(s,peer,when){
   core=Pilot.core
   const n=core.wake_render(when,field.centre.value.x,field.centre.value.y)
   if(!mem||!mem.length)mem=new Float32Array(core.memory.buffer,core.wake_ptr(),4096*12)
   data.array.set(mem.subarray(0,n*12))
   const count=peerWaves.write(when,peer,s.current?.vx||0,s.current?.vy||0,data.array,n)
   const total=n+count
   if(total){data.clearUpdateRanges();data.addUpdateRange(0,total*12);data.needsUpdate=true}
   g.instanceCount=total
   renderer.setRenderTarget(rt);renderer.render(scene,lens)
   return count
  }
 }
}

 const rays=makeRays()
 function release(){
   if(!a)return
   rays.release();a.dispose();b.dispose();flowA.dispose();flowB.dispose();a=b=flowA=flowB=null;u.momentum.value=null;field.oldFlow.value=null;pixels=0
   u.wakeMap.value=null;field.oldWake.value=null
 }
 function reset(width){
   release()
   const type=renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
   // 128/255 is the exactly representable rest state on byte-only GPUs.
   field.zeroVelocity.value=type===T.UnsignedByteType?128/255:.5
   rays.reset(width,type);pixels=width;a=new T.WebGLRenderTarget(width,width,{type,depthBuffer:false});b=a.clone();flowA=a.clone();flowB=a.clone()
 }
 function level(x,z){
   const i=x-cx+44,j=z-cz+44
   if(i<0||i>=87||j<0||j>=87)return 0
   const p=4*((i|0)+N*(j|0)),f=i%1,g=j%1
   return (buffer[p]*(1-f)+buffer[p+4]*f)*(1-g)+(buffer[p+4*N]*(1-f)+buffer[p+4*N+4]*f)*g
 }
 function load(s,off){
   const grid=s.hydro
   if(!grid||off){buffer.fill(0);tick=-1;return}
   if(tick!==grid[2]||who!==s){
     if(!mem||!mem.length)mem=new Float32Array(Pilot.core.memory.buffer,Pilot.core.water_grid(),N*N*4)
     const du=grid[0]-cx,dv=grid[1]-cz
     if(who!==s||tick<0||tick>grid[2]||Math.abs(du)+Math.abs(dv)>3)buffer.set(mem)
     else if(du||dv){
      const offset=4*(dv*N+du)
      if(offset>0)buffer.copyWithin(0,offset)
      else buffer.copyWithin(-offset,0,buffer.length+offset)
     }
     target.set(mem);cx=grid[0];cz=grid[1];tick=grid[2]
     field.hydroOrigin.value.set(cx,cz)
   }
   const mix=1-Math.exp(-Math.max(0,Math.min(.25,s.time-last))*29)
   for(let i=0;i<buffer.length;i++)buffer[i]+=mix*(target[i]-buffer[i])
   map.needsUpdate=true
 }
 // Include the traffic vessels and the unpowered barge in this surface
 // pass. Their positions come from the simulation, never from camera LOD.
 function batch(s,level,barge,peer){
   const ships=Stages.traffic(s,level)
   let n=0
   for(let i=-2;i<ships.length;i++){
     const o=i===-2?peer:i===-1?barge:ships[i]
     if(!o||Math.abs(o.x-field.centre.value.x)>100||Math.abs(o.y-field.centre.value.y)>100)continue
     const vx=(o.vx||0)-(s.current?.vx||0),vz=(o.vy||0)-(s.current?.vy||0)
     if(vx*vx+vz*vz<.015)continue
     const j=n*4
     traffic[j]=o.x;traffic[j+1]=o.y;traffic[j+2]=Math.cos(o.h);traffic[j+3]=Math.sin(o.h)
     lengths[j]=i===-2?o.width*.5:i===-1?7:o.w*.5;lengths[j+1]=i===-2?o.length*.5:i===-1?18:o.l*.5
     lengths[j+2]=vx*traffic[j+2]+vz*traffic[j+3]
     lengths[j+3]=vz*traffic[j+2]-vx*traffic[j+3]
     if(++n===13)break
   }
   field.nearCount.value=n
 }
 let peerRayCount=0,hadPeer=false
 function update(s,level,barge,peer,spectatorTime){
   const peerChanged=Boolean(peer)!==hadPeer
   hadPeer=Boolean(peer)
   const tideX=s.current?.vx||0,tideY=s.current?.vy||0
   const dx=peer?peer.vx-tideX:0,dy=peer?peer.vy-tideY:0,speed=Math.hypot(dx,dy)
   const strength=Math.min(1,Math.max(0,(speed-.24)/3.4))
   u.coopWakeSize.value.set(strength,peer?peer.width*.5:0,peer?peer.length*.5:0)
   if(strength)u.coopWakePose.value.set(peer.x,peer.y,dx/speed,dy/speed)
   const off=home.open,quality=lastTier,when=spectatorTime??s.time
   const fresh=s!==who||when<last||when-last>.35||tick<0||Math.abs(s.x-cx)+Math.abs(s.y-cz)>12
   load(s,off)
   const dt=fresh?1/60:Math.min(.105,when-last)
   const next=quality===2?800:quality===1?480:288
   const id=s.vesselType||'asd',sn=Math.sin(s.h),cs=Math.cos(s.h)
   if(lastType!==id){
    for(let k=0;k<29;k++)table[k]=halves[id][k]*.01
    field.tips.value.fromArray(ends[id]);lastType=id
    u.shipWidths.value=table;u.shipEnds.value=field.tips.value
    last=-1
   }
   if(off){u.wakeActive.value=0;last=-1;return}
   if(!peerChanged&&!fresh&&dt<.00001&&a&&pixels===next)return
   let blank=fresh||pixels!==next
   if(pixels!==next)reset(next)

   const vx=s.vx-(s.current?.vx||0),vz=s.vy-(s.current?.vy||0)
   field.tide.value.set(s.current?.vx||0,s.current?.vy||0)
   field.hull.value.set(s.x,s.y,cs,sn)
   field.flow.value.set(cs*vx+sn*vz,cs*vz-sn*vx,s.w,Ocean.slam)
   field.clock.value.set(dt,when,blank?0:1,1/pixels)
   const stride=P/pixels
   field.oldCentre.value.copy(field.centre.value)
   // Track the previous course on a slowly moving, texel-aligned patch.
   // A sudden change of heading never moves old foam with the boat.
   const lead=blank?0:Math.exp(-dt*.72)
   const lag=field.centre.value
   const followX=(s.x-4.3*vx),followY=(s.y-4.3*vz)
   if(blank)historyAnchor.set(s.x,s.y)
   historyAnchor.x=historyAnchor.x*lead+(1-lead)*followX
   historyAnchor.y=historyAnchor.y*lead+(1-lead)*followY
   lag.set(Math.round(historyAnchor.x/stride)*stride,Math.round(historyAnchor.y/stride)*stride)
   for(let j=0;j<2;j++){
    const single=id==='single'||id==='singleAsd',bow=id==='singleAsd'&&j===1
    const power=s.load[j],sign=Math.sign(power),rudder=s.rudder*.62
    const jet=j?field.inputB.value:field.inputA.value
    jet.set(single?0:(j?3.4:-3.4),bow?-10:8.8,
      bow?-sign:id==='asd'||id==='singleAsd'?Math.sin(s.angle[j])*sign:Math.sin(rudder),
      bow?0:id==='asd'||id==='singleAsd'?-Math.cos(s.angle[j])*sign:Math.cos(rudder)*sign)
    field.jets.value.setComponent(j,(id==='single'&&j?0:Math.abs(power))*(bow?.62:1))
   }
   batch(s,level,barge,peer)
   const prior=renderer.getRenderTarget()
   try{
    peerRayCount=rays.draw(s,peer,when)
    field.oldWake.value=a.texture
    field.oldFlow.value=flowA.texture
    panel.material=currentPass
    renderer.setRenderTarget(flowB);renderer.render(quad,lens)
    const flowTmp=flowA;flowA=flowB;flowB=flowTmp
    u.momentum.value=flowA.texture
    panel.material=pass
    renderer.setRenderTarget(b);renderer.render(quad,lens)
    const old=a;a=b;b=old
   }finally{renderer.setRenderTarget(prior)}
   u.wakeActive.value=1;u.wakeMap.value=a.texture;u.wakeCenter.value.copy(field.centre.value)
   last=when;who=s
 }
 return {update,level,release,get peerRayCount(){return peerRayCount},get state(){return [cx,cz,tick,pixels,u.wakeActive.value]}}
})()

;// Hardware in panel-local metres. A static batch per finish keeps the cost
// independent of the number of screws, knurls and ticks on the two scales.
window.Wheelhouse=(()=>{
 const PI=Math.PI,turn=2*PI
 const ink='#06151b',soft='#95b9c2',mint='#75e9c6',warm='#ffd278',ice='#f3f5e2',alarm='#ff6b43'
 // These are the same unit conversions and reserve thresholds as the HUD.
 const heading=h=>String(((Math.round((h*180/PI+360)%360)%360)+360)%360).padStart(3,'0')+'°'
 const speed=()=>Math.hypot(s.vx,s.vy)*1.94384
 const reserve=()=>s.metered?Math.max(0,Math.min(100,Math.ceil(s.fuel))):null
 const fuelColor=p=>p==null?soft:p<15?alarm:p<30?warm:mint
 const fuelText=p=>p==null?'—':p+'%'
 function print(c,v,x,y,size,col=ice,max=500,align='center'){
  c.font='700 '+size+'px Barlow, Arial, sans-serif'
  c.textBaseline='middle';c.textAlign=align
  c.fillStyle=col;c.fillText(v,x,y,max)
 }
 function fill(c,x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
 function circle(c,x,y,r,col){
  c.beginPath();c.arc(x,y,r,0,turn);c.fillStyle=col;c.fill()
 }
 function arc(c,x,y,r,start,end,w,col){
  c.lineWidth=w;c.strokeStyle=col;c.beginPath()
  c.arc(x,y,r,start-PI/2,end-PI/2);c.stroke()
 }
 function metallic(c,x,y,w,bronze){
  const m=c.createLinearGradient(x-w,y-w*.45,x+w,y+w*.45)
  const cols=bronze?['#29180a','#c8954a','#ffdda0','#7a5226','#efd596','#523312','#deaa56']:
    ['#1b2124','#788282','#e3e3d2','#4f6769','#bec9bb','#293437','#bac9c8']
  cols.forEach((v,i)=>m.addColorStop(i/6,v));return m
 }
 function seal(c,x,y,v,metal){
  circle(c,x,y,v+2,'#0c1517');circle(c,x,y,v,metal)
  c.save();c.translate(x,y);c.rotate(x*.41+y*.89)
  fill(c,-v*.84,-1,v*1.68,2,'#151819');c.restore()
 }
 function pump(c,x,y,r,col){
  c.save();c.translate(x,y);c.scale(r/24,r/24)
  c.strokeStyle=col;c.lineWidth=2.4;c.lineJoin='round'
  c.beginPath();c.moveTo(1,22);c.lineTo(16,22);c.moveTo(4,22)
  c.lineTo(4,2);c.lineTo(14,2);c.lineTo(14,22)
  c.moveTo(14,12);c.bezierCurveTo(20,11,13,20,19,20)
  c.quadraticCurveTo(22,20,22,17);c.lineTo(22,8);c.lineTo(17,3);c.stroke()
  fill(c,6.4,5,5.3,4.2,col);c.restore()
 }
 function reserveBar(c,x,y,w,h,p){
  const n=w>220?22:14,col=fuelColor(p)
  fill(c,x-3,y-3,w+6,h+6,'#020a0d')
  for(let i=0;i<n;i++){
   const dx=x+i*w/n,sz=w/n-2
   fill(c,dx,y,sz,h,i/n<.15?'#542624':'#294049')
   if(p!=null)fill(c,dx,y,sz*Math.max(0,Math.min(1,p*n*.01-i)),h,col)
  }
  fill(c,x+.15*w-2,y+h,4,6,alarm)
 }
 // A rotating compass card and instrument-specific index spacing. The
 // tachometer's dial reads hundreds, the counter below reads actual RPM.
 function dial(c,name,v,lo,hi,steps,vintage){
  const compass=name==='COMPASS',rpm=name.includes('RPM'),speedo=name==='kn'
  const fuel=name==='FUEL',rudder=name==='RUDDER °'
  const p=fuel?v:null,low=p!=null&&p<15
  const metal=metallic(c,192,192,182,vintage)
  const paper=c.createRadialGradient(176,187,28,190,190,173)
  const colors=vintage?['#fff3ce','#eddfb6','#dfc898','#938157']:['#142c32','#0e232c','#071419','#020709']
  colors.forEach((q,i)=>paper.addColorStop([0,.62,.88,1][i],q))
  const fg=vintage?'#24251e':'#f4f1d9',needle=vintage?'#ba361b':'#ff6840'
  circle(c,192,192,192,'#050c0d');circle(c,192,192,188,metal)
  circle(c,192,192,179,'#31271e');circle(c,192,192,175,paper)
  c.save();c.translate(192,192)
  const stop=fuel?.658:.757,start=compass?-v:-stop*PI,span=compass?turn:stop*turn
  const count=compass?72:fuel?20:rudder?14:steps*5
  if(fuel)arc(c,0,0,160,start,start+.15*span,13,'#c43c1b')
  if(rpm)arc(c,0,0,164,start+.8889*span,start+span,8,'#b24425')
  if(rudder){
   arc(c,0,0,170,start,-.04,5,'#b33415')
   arc(c,0,0,170,.04,-start,5,'#16815c')
  }
  for(let i=0;i<=count-(compass?1:0);i++){
   const v=i/count,a=start+span*v
   const major=rudder?(i%2===1||i===0||i===count):i%(compass?9:5)===0
   c.save();c.rotate(a);fill(c,major?-2.45:-1,-165,major?4.9:2,major?23:11,fg);c.restore()
   if(!major)continue
   const cap=compass?['N','NE','E','SE','S','SW','W','NW'][i/9]:
    fuel?['E','¼','½','¾','F'][i/5]:Math.round((lo+(hi-lo)*v)/(rpm?100:1))
   if(rudder&&(i===0||i===count))continue
   print(c,cap,Math.sin(a)*115,-Math.cos(a)*115,compass?34:31,compass&&!i?needle:fg)
  }
  if(compass){
   for(let i=0;i<8;i++){
    c.save();c.rotate(i*PI/4-v)
    c.beginPath();c.moveTo(0,i%2?-49:-78);c.lineTo(-10,3);c.lineTo(10,3)
    c.fillStyle=i===0?needle:fg;c.fill();c.restore()
   }
   c.beginPath();c.moveTo(-9,-172);c.lineTo(9,-172);c.lineTo(0,-131);c.fillStyle=needle;c.fill()
  }else{
   const value=fuel?fuelText(p):rpm?Math.round(v):speedo?v.toFixed(2):v.toFixed(1)+'°'
   const title=fuel?(low?'FUEL LOW':'FUEL'):rpm?'RPM ×100':speedo?'KNOTS':'RUDDER'
   const hasValue=!fuel||p!=null
   if(hasValue){
    const t=start+span*Math.max(0,Math.min(1,(v-lo)/(hi-lo)))
    c.save();c.rotate(t);c.shadowColor='#05070877';c.shadowBlur=5;c.shadowOffsetX=4;c.shadowOffsetY=5
    c.beginPath();c.moveTo(-2,-157);c.lineTo(2,-157);c.lineTo(8,30);c.lineTo(-8,30)
    c.fillStyle=needle;c.fill();c.restore()
   }
   print(c,title,0,48,24,low?'#9b200b':fg,133)
   const y=fuel?84:112
   fill(c,-62,y-22,124,44,low?'#771b09':'#121a1b')
   print(c,value,0,y+1,fuel?45:39,low?'#fff4d8':vintage?warm:mint,117)
   if(fuel)reserveBar(c,-83,122,166,13,p)
  }
  circle(c,0,0,16,'#161817');circle(c,0,0,11,metal);circle(c,0,0,4,'#161b1d')
  for(const sign of [-1,1])seal(c,sign*134,124,4,metal)
  c.restore()
 }
 // BridgeNav owns the actual radar returns. This is a compass scale around
 // those returns, keyed to its 100 m / 25 m range setting.
 function radar(c,x,y,r,t){
  c.save();BridgeNav.radar(c,x,y,r*.881,t)
  c.translate(x,y)
  for(let i=0;i<72;i++){
   c.save();c.rotate(i*turn/72)
   fill(c,i%6?-1:-2,-r*.978,i%6?2:4,i%6?6:13,i%6?'#397667':'#a7eab6')
   c.restore()
  }
  // Decaying phosphor tail follows the actual antenna sweep period.
  const angle=t*turn/3000
  for(let i=0;i<9;i++){
   const direction=angle-PI/2-.056*i
   c.beginPath();c.moveTo(0,0);c.arc(0,0,r*.862,direction-.057,direction);c.closePath()
   c.fillStyle='rgba(83,255,145,'+(.166-.017*i)+')';c.fill()
  }
  arc(c,0,0,r*.889,0,turn,1.8,'#39685f')
  fill(c,-3,-r,6,23,warm)
  c.restore()
 }
 function multifunction(c,t,id){
  const p=reserve(),warning=p!=null&&p<15,v=speed()
  const shade=c.createLinearGradient(0,0,0,420)
  shade.addColorStop(0,'#0a1e26');shade.addColorStop(1,'#041117')
  fill(c,0,0,1440,420,shade)
  radar(c,184,211,171,t)
  print(c,'100 m',81,376,29,soft,106)
  c.save();BridgeNav.chart(c,1072,33,352,false,true);c.restore()
  for(const x of [367,1055])fill(c,x,29,2,358,'#35515a')
  const dir=v<.05?'—':heading(Math.atan2(s.vx,-s.vy))
  for(const [x,n,val] of [[450,'HDG',heading(s.h)],[608,'SOG  kn',v.toFixed(2)],[767,'COG',dir],[940,'ROT  °/min',(s.w*10800/PI).toFixed(1)]]){
   print(c,n,x,49,34,soft,168);print(c,val,x,104,61,ice,x===940?193:148)
  }
  fill(c,386,146,648,3,'#416067')
  fill(c,710,162,2,137,'#395360')
  for(let j=0;j<2;j++){
   const i=id==='asd'?j:1-j,bow=id==='singleAsd'&&i===1
   const x=389+j*335,power=s.power[i],percent=Math.round(power*100)
   const tag=bow?'BOW':id==='singleAsd'?'MAIN':i?'STBD':'PORT'
   const side=bow?soft:id==='singleAsd'?ice:i?mint:'#ff8d6a'
   fill(c,x,169,8,30,side)
   print(c,tag,x+21,186,36,side,126,'left')
   print(c,bow?'THRUSTER':Math.round(s.rpm[i])+' RPM',x+303,186,36,soft,169,'right')
   print(c,bow?(percent<0?'PORT':percent>0?'STBD':'N'):heading(s.angle[i]+PI),x,252,57,ice,137,'left')
   print(c,(bow?Math.abs(percent):percent)+'%',x+303,252,57,mint,155,'right')
  }
  fill(c,386,309,648,3,'#416067')
  const col=fuelColor(p)
  if(warning)fill(c,381,318,663,80,'#661c10')
  pump(c,398,339,41,col)
  print(c,warning?'LOW':'FUEL',454,362,41,warning?ice:col,101,'left')
  reserveBar(c,570,347,298,27,p)
  print(c,fuelText(p),1025,363,59,warning?ice:col,146,'right')
 }
 function twinMain(c){
  const rud=s.rudder*180/PI
  fill(c,0,0,512,310,ink)
  for(const [y,n,v,t] of [[59,'HDG',heading(s.h),ice],[157,'KN',speed().toFixed(2),mint],[253,'RUD',rud.toFixed(1)+'°',warm]]){
   print(c,n,37,y,49,soft,122,'left')
   print(c,v,477,y,74,t,292,'right')
   if(y!==253)fill(c,34,y+47,444,3,'#35505b')
  }
 }
 function twinFuel(c){
  const p=reserve(),col=fuelColor(p),warning=p!=null&&p<15
  fill(c,0,0,400,400,ink)
  const start=-.718*PI,span=1.436*PI
  for(let i=0;i<40;i++){
   const a=start+span*i/40
   arc(c,200,192,153,a,a+span*.021,21,i<6?'#62291c':'#193844')
   if(p!=null&&i*2.5<p)arc(c,200,192,153,a,a+Math.min(1,.4*p-i)*span*.021,21,col)
  }
  pump(c,168,82,64,col)
  print(c,fuelText(p),200,203,100,warning?alarm:ice,242)
  print(c,warning?'FUEL LOW':'FUEL',200,275,43,col,190)
  print(c,'E',60,287,34,ice);print(c,'F',340,287,34,ice)
  reserveBar(c,34,335,332,25,p)
 }
 // A restrained moving highlight on the inner cover follows the eye as
 // the camera pans. The panel pixels themselves remain emissive.
 function lens(m){
  m.customProgramCacheKey=()=>'bridge-instrument-glass-v2'
  m.onBeforeCompile=sh=>{
   sh.uniforms.bridgeSun=water.material.uniforms.sunDir
   sh.vertexShader='varying vec3 dialNormal,dialEye;\n'+sh.vertexShader
    .replace('#include <project_vertex>',`#include <project_vertex>
     dialNormal=normalMatrix*normal;
     dialEye=-mvPosition.xyz;`)
   sh.fragmentShader='varying vec3 dialNormal,dialEye;uniform vec3 bridgeSun;\n'+sh.fragmentShader
    .replace('#include <opaque_fragment>',`
     vec3 toward=normalize(dialEye);
     vec3 n=normalize(dialNormal);
     vec3 reflectLens=inverseTransformDirection(reflect(-toward,n),viewMatrix);
     float side=abs(dot(toward,n));
     float veil=(1.-side)*(1.-side);
     float sky=smoothstep(-.12,.38,reflectLens.y);
     float daylight=smoothstep(.02,.105,bridgeSun.y);
     float glint=pow(max(0.,dot(reflectLens,bridgeSun)),112.);
     outgoingLight+=daylight*(vec3(.048,.093,.114)*(.047+veil)*sky+vec3(.096,.054,.023)*glint);
     #include <opaque_fragment>`)
  }
 }
 function fit(T,rig,id,nodes,devices){
  const tau=2*Math.PI,batches=new Map()
  function append(g,x,y,z,code,metal,rough,lit=0){
   const key=[metal,rough,lit].join('/')
   let e=batches.get(key)
   if(!e)batches.set(key,e={metal,rough,lit,points:[],normals:[],paint:[],indices:[]})
   const off=e.points.length/3,c=new T.Color(code)
   g.translate(x,y,z)
   const {position,normal}=g.attributes
   for(let i=0;i<position.count;i++){
    e.points.push(position.getX(i),position.getY(i),position.getZ(i))
    e.normals.push(normal.getX(i),normal.getY(i),normal.getZ(i))
    e.paint.push(c.r,c.g,c.b)
   }
   for(const j of g.index.array)e.indices.push(off+j)
   g.dispose()
  }
  const steel=[.76,.29],matt=[.09,.74],lamp=[.1,.25,1]
  function ring(x,y,z,r,b,col,finish){
   append(new T.TorusGeometry(r,b,7,68).rotateX(-Math.PI/2),x,y,z,col,...finish)
  }
  function disc(x,y,z,r,h,color,finish,sides=52){
   append(new T.CylinderGeometry(r,r*1.025,h,sides),x,y,z,color,...finish)
  }
  function bolt(x,y,z,n){
   disc(x,y,z,.0032,.0013,0xbfc3bb,steel,10)
   append(new T.BoxGeometry(.0045,.00042,.00082).rotateY(n*2.34),x,y+.00072,z,0x121a1c,...matt)
  }
  function legend(x,y,z,w,h,label,col){
   const board=document.createElement('canvas');board.width=768;board.height=142
   const c=board.getContext('2d')
   c.fillStyle='#171e20';c.fillRect(0,0,768,142)
   c.strokeStyle='#879193';c.lineWidth=4;c.strokeRect(6,6,756,130)
   c.fillStyle=col;c.fillRect(20,21,16,100);c.fillRect(732,21,16,100)
   c.font='bold 88px Arial';c.fillStyle='#f6efd8';c.textAlign='center'
   c.fillText(label,384,104,620)
   const tex=new T.CanvasTexture(board);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
   const tag=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map:tex,roughness:.80,metalness:.09,emissiveMap:tex,emissive:0x494f52}))
   tag.rotation.x=-Math.PI/2;tag.position.set(x,y,z);rig.add(tag)
  }
  for(const node of [nodes.ASD_Port,nodes.ASD_Starboard,nodes.ASD_Main]){
    if(!node)continue
    const {x,y,z}=node.position
    const port=x<0,colour=port?0xef482f:0x31cca2
    if(id==='asd'){
     disc(x,y-.005,z,.101,.011,0x0d1419,matt,96)
     ring(x,y+.0015,z,.099,.002,0xb0ada0,steel)
     ring(x,y+.002,z,.073,.0014,0x6a7370,steel)
     for(let i=0;i<72;i++){
      const a=i*tau/72,major=i%6===0,mid=i%2===0,r=major?.085:mid?.088:.09
      append(new T.BoxGeometry(major?.0031:.0015,.001,major?.015:mid?.009:.005).rotateY(-a),
        x+r*Math.sin(a),y+.001,z-r*Math.cos(a),major?colour:0xc2c4b4,...lamp)
     }
     for(let n=0;n<6;n++)bolt(x+.065*Math.cos(tau*n/6),y+.001,z+.065*Math.sin(tau*n/6),n)
     legend(x,.439,.211,.166,.039,port?'PORT  ASD':'STBD  ASD',port?'#e65040':'#44cfa0')
     disc(x,.439,.181,.0058,.003,colour,lamp)
    }
    ring(x,y+.013,z,.048,.00165,0xced5d1,steel)
    ring(x,y+.006,z,.050,.00185,0x111820,matt)
    ring(x,y+.002,z,.053,.0014,0x8b928f,steel)
  }
  if(id==='asd'){
    // Backlit switch legends and emergency stop protection.
    for(let i=0;i<2;i++){
      const x=-.193+.063*i
      ring(x,.449,-.013,.017,.0022,0x989b91,steel)
      ring(x,.436,.052,.016,.0014,0x929998,steel)
      disc(x,.455,-.013,.012,.006,i?0xb52d1b:0x22b571,lamp)
    }
    for(const x of [-.25,.25]){
     for(let j=0;j<4;j++)bolt(x,.439,-.012+.04*j,j)
    }
    ring(.192,.441,.049,.034,.0021,0xc5b070,steel)
    disc(.192,.471,.049,.024,.003,0xa32316,matt)
    legend(.186,.439,.102,.095,.018,'E - STOP','#e44b26')
    legend(-.157,.439,.102,.127,.018,'AUX  POWER','#cfb15b')
    // Mechanical lip of the lower hatch.
    append(new T.BoxGeometry(.51,.014,.007),0,.424,.145,0x303539,...matt)
    append(new T.BoxGeometry(.50,.0014,.005),0,.431,.145,0x898e89,...steel)
  }
  // Additional sealed gauge on the old port wing and on the spare
  // switch panel of the twin-screw console. Both are real cabin geometry.
  const bronze=[.73,.313]
  function plinth(x,y,z,tilt){
   const sine=Math.sin(tilt),cosine=Math.cos(tilt)
   return function place(g,a,b,d,color,finish){
    append(g.rotateX(tilt),x+a,y+b*cosine-d*sine,z+b*sine+d*cosine,color,...finish)
   }
  }
  function mounting(put,w,d,trim,back,slots){
   for(const side of [-1,1]){
    put(new T.BoxGeometry(w+.009,.012,.0065),0,-.003,side*(d+.006)*.5,back,matt)
    put(new T.BoxGeometry(w+.011,.002,.0019),0,.003,side*(d+.003)*.5,trim,steel)
    put(new T.BoxGeometry(.008,.012,d+.014),side*(w+.008)*.5,-.003,0,back,matt)
    put(new T.BoxGeometry(.0018,.002,d+.017),side*(w+.003)*.5,.002,0,trim,steel)
    for(const dir of [-1,1]){
     const X=side*(w+.008)*.5,Z=dir*(d-.005)*.5
     put(new T.CylinderGeometry(.002,.002,.0017,10),X,.003,Z,0xbcbaab,steel)
     put(new T.BoxGeometry(.0031,.0007,.00048).rotateY(X*26+dir),X,.00382,Z,0x1b2223,matt)
    }
   }
   if(slots)for(let i=-4;i<=4;i++)put(new T.BoxGeometry(.012,.002,.002),i*.014,.0035,d*.5+.004,i===4?0x4fffcc:0x252c2c,i===4?lamp:matt)
  }
  const ink=0x12191b
  function indicator(x,y,z,tilt,r,round){
   const place=plinth(x,y,z,tilt),W=round?384:400
   const surface=document.createElement('canvas');surface.width=W;surface.height=W
   const context=surface.getContext('2d'),tex=new T.CanvasTexture(surface)
   tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
   const face=round?new T.CircleGeometry(r,72):new T.PlaneGeometry(r*2,r*2)
   const display=new T.Mesh(face,new T.MeshBasicMaterial({map:tex,toneMapped:false}))
   display.name='Fuel reserve';display.rotation.x=tilt-PI*.5;display.position.set(x,y,z)
   rig.add(display)
   let last=-2
   devices.push(()=>{
    const p=reserve()
    if(last===p)return
    last=p
    context.save()
    fill(context,0,0,W,W,'#050e14')
    if(round)dial(context,'FUEL',p,0,100,4,true)
    else twinFuel(context)
    const film=context.createLinearGradient(0,0,110,W)
    film.addColorStop(0,'#b9d6df29');film.addColorStop(.31,'#b9d6df09')
    film.addColorStop(.32,'#0f2c3306');film.addColorStop(1,'#0f2c330d')
    fill(context,0,0,W,W,film)
    context.restore();tex.needsUpdate=true
   })
   if(round){
    place(new T.CylinderGeometry(r+.008,r+.004,.056,64),0,-.029,0,0x281c10,matt)
    for(const [radius,depth,bore] of [[r+.004,.0,.0047],[r+.002,.003,.002],[r+.005,-.036,.0026]]){
     place(new T.TorusGeometry(radius,bore,7,72).rotateX(-PI/2),0,depth,0,0xd3ab65,bronze)
    }
    const pz=z-.032,px=x
    disc(px,.564,pz,.049,.011,0x261e15,matt)
    disc(px,.57,pz,.046,.006,0xb79452,bronze)
    disc(px,.602,pz,.021,.066,0x795333,bronze)
    for(const k of [-1,1])bolt(px+.034*k,.573,pz,2+k)
   }else{
    place(new T.BoxGeometry(r*2+.014,.041,r*2+.016),0,-.021,0,0x1d2b31,matt)
    mounting(place,r*2,r*2,0x819095,ink,false)
   }
  }
  if(id==='single'){
   indicator(-.377,.674,.064,1.055,.065,true)
   // Cast brass collar and central retainer on the wood wheel.
   const hub=plinth(0,.422,.270,PI/2)
   hub(new T.CylinderGeometry(.049,.061,.017,52),0,-.006,0,0xc59351,bronze)
   hub(new T.TorusGeometry(.042,.0031,6,48).rotateX(-PI/2),0,.002,0,0xf6c974,bronze)
   hub(new T.CylinderGeometry(.021,.021,.012,6),0,.006,0,0x423427,steel)
  }
  if(id==='twin')indicator(-.183,.663,.039,.975,.062,false)
  // All screen frames use the panel's measured tilt, including the
  // single ASD which has a shallower glass angle.
  for(const n of Object.values(nodes)){
   if(!n.name.startsWith('Glass_'))continue
   const shape=n.children[0]?.geometry
   if(!shape)continue
   shape.computeBoundingBox()
   const {x,y,z}=n.position,size=shape.boundingBox.getSize(new T.Vector3())
   const put=plinth(x,y,z,n.rotation.x)
   const round=id==='single'||n.name.includes('RPM')||n.name==='Glass_Radar'
   if(round){
    const tone=id==='single'?0xd9b379:0xacb4af
    put(new T.TorusGeometry(size.x*.5,.00189,6,56).rotateX(-PI/2),0,.001,0,tone,steel)
    put(new T.TorusGeometry(size.x*.5+.0034,.00125,6,56).rotateX(-PI/2),0,.0009,0,ink,matt)
   }else mounting(put,size.x,size.z,0x798184,ink,n.name==='Glass_Main'&&id!=='twin')
  }
  if(id==='singleAsd'){
   const x=.375,z=.14,y=.597
   ring(x,y+.004,z,.101,.00184,0xccd2c6,steel)
   for(let i=0;i<72;i++){
    const a=i*tau/72,major=i%6===0
    append(new T.BoxGeometry(major?.003:.0013,.0015,major?.016:.006).rotateY(-a),
     x+.089*Math.sin(a),y+.006,z-.089*Math.cos(a),major?0x35cbb2:0xd2cbac,...lamp)
   }
   for(const [x,label] of [[-.376,'BOW'],[.376,'MAIN  ASD']])legend(x,.587,.249,.141,.027,label,x>0?'#45d7af':'#ffa15a')
   for(const u of [-.052,.052]){
    ring(-.373+u,.593,.144,.0045,.00084,0xd0c4aa,steel)
   }
   // Protected ignition keys and the master breaker between the two grips.
   for(const side of [-1,1]){
    const bx=.051*side
    ring(bx,.59,.13,.021,.0026,0xc0bbab,steel)
    disc(bx,.595,.13,.017,.012,0x081215,matt,36)
    append(new T.BoxGeometry(.014,.019,.039).rotateY(-.41),bx,.608,.13,0x2e3b40,...matt)
    append(new T.BoxGeometry(.002,.003,.015).rotateY(-.41),bx,.618,.13,0xf0dba0,...lamp)
   }
   legend(0,.588,.186,.16,.027,'AUX   /   MAIN','#d99d45')
  }
  for(const e of batches.values()){
   const g=new T.BufferGeometry()
   for(const [k,a] of [['position',e.points],['normal',e.normals],['color',e.paint]])g.setAttribute(k,new T.Float32BufferAttribute(a,3))
   g.setIndex(e.indices)
   const m=new T.MeshStandardMaterial({vertexColors:true,metalness:e.metal,roughness:e.rough,envMapIntensity:.85})
   if(e.lit)m.onBeforeCompile=s=>s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=diffuseColor.rgb*.57;')
   const set=new T.Mesh(g,m);set.name='Console hardware';rig.add(set)
  }
 }
 return {fit,dial,radar,twinMain,multifunction,lens,reserve}
})()

;// Water on the outside of the bridge glazing. Positions in cabin metres.
// All beads are drawn to one shared normal/coverage buffer. Resolve them
// against the actual scene after tonemapping, in the plane of the windscreen.
window.Panes=(()=>{
 const T=THREE,limit=1300,pool=Array.from({length:limit},()=>({life:0}))
 let rng=957,head=0,hits=0,runs=0,count=0,clock=-1,credit=0,burst=0,owner,rack
 let lastPulse=-10,lastWipe=-10,sweep=-1,rt=null
 const random=()=>((rng=(1664525*rng+1013904223)>>>0)/4294967296),sat=x=>Math.max(0,Math.min(1,x))
 const drops=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,2)
 const geo=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(2,2)
 geo.setIndex(quad.index);geo.setAttribute('position',quad.attributes.position)
 const data=new Float32Array(limit*4),state=new Float32Array(limit*4)
 const attr=a=>new T.InstancedBufferAttribute(a,4).setUsage(T.DynamicDrawUsage)
 geo.setAttribute('bead',attr(data));geo.setAttribute('shape',attr(state))
 const mat=new T.ShaderMaterial({
  depthWrite:false,depthTest:false,transparent:true,toneMapped:false,
  vertexShader:`attribute vec4 bead,shape;varying vec2 q;varying vec4 form;
    void main(){
     form=shape;q=position.xy*1.13;
     vec2 p=bead.xy+q*bead.zw;
     gl_Position=vec4(p*vec2(.5,1.),0.,1.);
    }`,
  fragmentShader:`varying vec2 q;varying vec4 form;
   void main(){
    vec2 u=q;
    u.x+=form.z*(1.-u.y*u.y)+.078*sin(5.*q.y+form.w);
    u.x*=1.+.4*form.y*(q.y+.45);
    float d=dot(u,u);
    float a=(1.-smoothstep(.59,1.08,d))*form.x;
    vec3 n=normalize(vec3(u.x,u.y*(1.-form.y*.62),sqrt(max(.001,1.-d))));
    gl_FragColor=vec4(.5+.5*n.xy,sqrt(max(0.,1.-d)),a);
   }`})
 const mesh=new T.Mesh(geo,mat);mesh.frustumCulled=false;drops.add(mesh)
 const un={glassInverse:{value:new T.Matrix4()},glassMap:{value:null},paneSize:{value:new T.Vector4()},glassAir:{value:new T.Vector4()}}
 const frag=`
   uniform sampler2D glassMap;uniform mat4 glassInverse;uniform vec4 paneSize,glassAir;
   vec3 refractGlass(vec3 c, vec2 pixel, float depth){
    if(paneSize.w<.5||depth<1.83)return c;
    vec2 screen=(pixel-viewRect.xy)/viewRect.zw*2.-1.;
    vec4 pt=glassInverse*vec4(screen,0.,1.);
    vec3 origin=vec3(0.,.24,0.);
    vec3 ray=normalize(pt.xyz/pt.w-origin);
    float divisor=ray.z+paneSize.y*ray.y;
    if(divisor>-.04)return c;
    float dist=(-1.720-origin.y*paneSize.y)/divisor;
    vec2 uv=origin.xy+ray.xy*dist;
    if(abs(uv.x)>paneSize.x||abs(uv.y)>.839)return c;
    float height=uv.y+.764;
    float salt=max(0.,.23-abs(.83-height))*.062;
    vec2 coord=uv*vec2(.25,.5)+.5;
    vec4 n=texture2D(glassMap,coord);
    vec2 offset=n.rg*2.-n.a;
    float area=n.a;
    // Leave the wiped sector visible as a very thin, drying salt film.
    float halfGlass=paneSize.x/paneSize.z;
    float edge=sqrt(max(0.,.81*.81-uv.x*uv.x));
    float ring=(1.-smoothstep(.0,.006,abs(height-edge-.56)))*(1.-smoothstep(halfGlass-.11,halfGlass-.04,abs(uv.x)));
    float hue=glassAir.y;
    vec3 skyColor=mix(vec3(.72,.856,.97),vec3(1.,.791,.516),mood.y);
    c=mix(c,skyColor,(salt+.032*ring)*hue);
    if(area<.014)return c;
    vec2 d=offset*vec2(.022,.035);
    vec2 v=clamp(pixel-d,viewRect.xy+.002,viewRect.xy+viewRect.zw-.002);
    vec3 back=texture2D(picture,v).rgb;
    vec3 shade=texture2D(picture,clamp(pixel+d*.67,.001,.999)).rgb;
    float rim=smoothstep(.28,.77,length(offset));
    float glint=pow(max(0.,dot(vec3(offset,n.b),normalize(vec3(-.43,.76,.47)))),12.);
    float caustic=pow(max(0.,dot(vec3(offset,n.b),normalize(vec3(.26,-.81,.52)))),5.);
    vec3 pearl=mix(back,shade,.21)*(1.-.72*rim);
    pearl+=skyColor*(.028*n.b+.89*caustic+2.33*glint+.11*area*rim)*(1.-.62*night());
    return mix(c,pearl,min(.97,area*1.17));
   }
 `
 function mount(cabin,profile){
  const r=profile.rake
  const arm=new T.Group();arm.name='Storm wiper';arm.position.set(0,-.766,-1.75+.766*Math.tan(r)+.055)
  const hinge=new T.Group();hinge.rotation.x=-r;hinge.add(arm);hinge.position.copy(arm.position);arm.position.set(0,0,0)
  cabin.add(hinge);arm.userData.dynamic=true
  const rubber=new T.MeshStandardMaterial({color:0x0f181f,roughness:.47,metalness:.26})
  const steel=new T.MeshStandardMaterial({color:0x47525a,roughness:.29,metalness:.68})
  const maxArc=Math.asin((profile.span/profile.panes-.055)/.81)
  const blade=new T.Group()
  blade.name='Linked vertical rubber blade'
  blade.position.y=.81;blade.userData.dynamic=true
  arm.add(blade)
  function strip(parent,x,y,z,w,h,d,m){
   const b=new T.Mesh(new T.BoxGeometry(w,h,d),m);b.position.set(x,y,z);parent.add(b)
  }
  // A parallel linkage keeps the blade vertical as it runs to each side.
  strip(arm,-.009,.403,.008,.010,.82,.012,steel)
  strip(arm,.009,.407,.008,.008,.81,.014,rubber)
  strip(arm,0,.192,.011,.027,.384,.018,rubber)
  strip(arm,0,.354,.014,.031,.015,.022,steel)
  strip(arm,0,0,.004,.061,.068,.035,rubber)
  strip(blade,0,.032,-.022,.016,1.071,.017,rubber)
  strip(blade,0,.032,-.011,.011,.693,.011,steel)
  strip(blade,0,.032,-.004,.023,.357,.015,rubber)
  strip(blade,0,0,.004,.036,.065,.036,steel)
  for(const at of [-.298,.358])strip(blade,0,at,-.004,.023,.028,.025,rubber)
  arm.rotation.z=maxArc;blade.rotation.z=-maxArc
  rack={cabin,arm,blade,maxArc,profile}
 }
 function emit(x,y,r,streak=false){
  const p=pool[head++%limit]
  p.x=x;p.y=y;p.radius=r;p.phase=random()*7;p.down=streak?0:Math.max(0.,r-.0069)*8
  p.speed=streak?0:Math.max(0.,r-.0072)*31*(.36+random())
  p.max=p.life=streak?.47+random()*.47:3.75+random()*5.9
  p.delay=random()*.45;p.streak=streak
 }
 function spawn(strength){
   const x=(random()-.5)*1.84
   const n=Math.round(71+strength*212)
   for(let j=0;j<n;j++){
    const px=x*.5+(random()+random()+random()-1.5)*1.35
    const py=-.655+(.31+random())*strength+(random()+random()-1.)*.71
    if(Math.abs(px)>1.91||Math.abs(py)>.86)continue
    emit(px,py,.00205+Math.pow(random(),2.75)*(.0074+.0085*strength))
   }
   hits++
 }
 function clear(){
  for(const p of pool)p.life=0
  credit=burst=count=hits=runs=0;lastPulse=lastWipe=-10;sweep=-1
 }
 function update(){
  if(!rack)return
  const {cabin,profile,arm,blade,maxArc}=rack,now=Ocean.time
  if(owner!==s||now<clock||home.open){
   owner=s;clear();clock=now;arm.visible=false
  }
  const dt=Math.max(0,Math.min(.16,now-clock));clock=now
  if(home.open||cameraView!=='bridge'){
   if(count)clear()
   arm.visible=false;return
  }
  if(dt>0){
   const power=Ocean.slam
   credit+=dt*(power*.85+Math.max(0,Ocean.wind-1.03)*.027)
   if(power>.27&&Ocean.wind>.54&&now-lastPulse>1.14&&credit>.018){
    burst=Math.max(.32,power);credit=0;lastPulse=now
   }
   if(burst>0&&now-lastPulse>.69){
    spawn(burst);burst=0
   }
   if(Ocean.wet>.27&&now-lastWipe>6.75&&hits>1&&sweep<0){
    sweep=0;arm.rotation.z=maxArc;lastWipe=now;runs++
   }
  }
  
  const prev=-.81*Math.sin(arm.rotation.z)
  if(sweep>=0){
   sweep+=dt
   if(sweep>=1.596)sweep=-1
  }
  arm.visible=true
  arm.rotation.z=maxArc*(sweep<0?1:Math.cos(3.94*sweep))
  blade.rotation.z=-arm.rotation.z
  const at=-.81*Math.sin(arm.rotation.z)
  const yc=.81*Math.cos(arm.rotation.z)-.766+.032
  let j=0
  for(const d of pool){
   if(d.life<=0)continue
   d.life-=dt
   if(d.y<-.865||d.life<=0){d.life=0;continue}
   if(at!==prev&&d.x>=Math.min(prev,at)-.010&&d.x<=Math.max(prev,at)+.010&&Math.abs(d.y-yc)<.537){
    d.life=0;continue
   }
   const age=d.max-d.life
   const before=d.y
   if(age>d.delay&&d.speed>0){
     d.down+=(d.speed-d.down)*(1.-Math.exp(-dt*3.55))
     d.x+=dt*d.down*(.685*player.rotation.z+.056*Math.cos(age*15+d.phase))
     d.y-=dt*d.down
     if(d.down*dt>.0005&&random()<dt*6.5)emit(d.x,before,d.radius*.41,true)
   }
   const v=Math.min(1,d.down*4.52),radius=1.36*d.radius*(.63+.37*sat(d.life*.49))
   const a=sat(age*22)*sat(d.life*2.)*(d.streak?.48:1.)
   data[j]=d.x;data[j+1]=d.y;data[j+2]=radius;data[j+3]=radius*(1+1.89*v)
   state[j]=a;state[j+1]=v;state[j+2]=.094*Math.sin(d.phase);state[j+3]=d.phase;j+=4
  }
  geo.instanceCount=count=j/4
  if(count){geo.attributes.bead.needsUpdate=geo.attributes.shape.needsUpdate=true}
 }
 const tint=new T.Color()
 function render(){
  un.paneSize.value.w=0
  if(!rack||!count||cameraView!=='bridge'||home.open)return
  const {profile,cabin}=rack
  if(!rt)rt=new T.WebGLRenderTarget(1536,768,{depthBuffer:false})
  const src=renderer.getRenderTarget(),alpha=renderer.getClearAlpha()
  renderer.getClearColor(tint)
  try{
   renderer.setRenderTarget(rt);renderer.setClearColor(0x000000,0);renderer.clear()
   renderer.render(drops,lens)
  }finally{renderer.setClearColor(tint,alpha);renderer.setRenderTarget(src)}
  un.glassMap.value=rt.texture
  un.paneSize.value.set(profile.span,Math.tan(profile.rake),profile.panes,1)
  un.glassAir.value.set(Ocean.time,Ocean.wet,0,0)
  un.glassInverse.value.copy(cabin.matrixWorld).invert().multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse)
 }
 function release(){rt?.dispose();rt=null;un.glassMap.value=null;un.paneSize.value.w=0}
 return {mount,update,render,release,frag,un,get stats(){return {hits,count,runs,sweep}}}
})()

;// Main view only. The reflection, bridge mirror and chart have independent viewports.
window.MarineLens=(()=>{
 const T=THREE,W=water.material.uniforms
 const scene2=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,.1,4)
 ortho.position.z=2
 const size=new T.Vector2(),logical=new T.Vector2(),vp=new T.Vector4(),sunPos=new T.Vector3()
 const un={...Panes.un,
  picture:{value:null},depthImage:{value:null},fogPass:{value:null},lightMap:{value:null},
  shadowPic:{value:null},pixels:{value:new T.Vector2()},kernel:{value:new T.Vector2()},
  sunScreen:{value:new T.Vector3()},viewRect:{value:new T.Vector4()},
  focus:{value:0},planes:{value:new T.Vector2()},fovScale:{value:1},inv:{value:new T.Matrix4()},
  eyeWorld:{value:new T.Vector3()},keyProject:{value:new T.Matrix4()},mood:W.waterLook,solar:W.sunDir
 }
 const common=`
  varying vec2 uv0;
  uniform sampler2D picture,depthImage,fogPass,lightMap,shadowPic;
  uniform vec2 pixels,kernel,planes;
  uniform vec3 sunScreen,solar,eyeWorld;
  uniform vec4 mood,viewRect;
  uniform mat4 inv,keyProject;
  uniform float fovScale,focus;
  float rangeAt(vec2 uv){
    float d=texture2D(depthImage,uv).r;
    return planes.x/(1.-d*(1.-planes.x/planes.y));
  }
  float interleave(){return fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));}
  float night(){return 1.-smoothstep(.034,.086,solar.y);}
  float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
 `
 const shader=body=>new T.ShaderMaterial({
  uniforms:un,depthTest:false,depthWrite:false,toneMapped:false,
  vertexShader:'varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:common+body
 })
 const air=shader(`
  #include <packing>
  // Paired horizon samples cancel the slope of flat walls and open water.
  float horizon(vec2 offset,float z,float radius){
    float h=z-rangeAt(uv0+offset);
    return clamp(h/(radius*.87),-1.,1.)*(1.-smoothstep(1.6,4.,abs(h)/radius));
  }
  void main(){
    vec2 pt=(uv0-viewRect.xy)/viewRect.zw;
    float z=rangeAt(uv0);
    float jitter=interleave(),occ=0.;
    if(z<210.){
      float phi=3.14159*jitter;
      vec2 rot=vec2(cos(phi),sin(phi));
      float sizePx=clamp(fovScale*1.58/max(1.,z),5.,46.);
      for(int i=0;i<6;i++){
        float r=1.43+sizePx*(float(i)+jitter)*.155;
        vec2 d=pixels*rot*r;
        float radius=r*z/fovScale;
        float block=horizon(d,z,radius)+horizon(-d,z,radius);
        occ+=max(0.,block-.112);
        rot=mat2(-.737,.676,-.676,-.737)*rot;
      }
      occ=min(.58,occ*.135)*(1.-smoothstep(95.,212.,z));
    }
    vec4 clip=inv*vec4(pt*2.-1.,1.,1.);
    vec3 ray=clip.xyz/clip.w-eyeWorld;
    float len=length(ray);
    ray/=len;
    float path=min(218.,z*len/planes.y);
    float lit=0.,beam=0.;
    float sunward=max(0.,dot(ray,solar));
    if(sunward>.26&&solar.y>.033){
      // Integrate a low salt haze against the directional light shadow volume.
      vec3 a=(keyProject*vec4(eyeWorld,1.)).xyz;
      vec3 delta=(keyProject*vec4(ray*path,0.)).xyz;
      for(int j=0;j<12;j++){
        float t=(float(j)+jitter)/12.;
        vec3 p=a+delta*t;
        float edge=max(abs(p.x-.5),abs(p.y-.5));
        float v=1.;
        if(edge<.5){
          float back=unpackRGBAToDepth(texture2D(shadowPic,p.xy));
          v=mix(smoothstep(-.0008,.00034,back-p.z),1.,smoothstep(.40,.5,edge));
        }
        float h=max(0.,eyeWorld.y+ray.y*path*t);
        float density=exp(-h*.041);
        lit+=v*density;
        beam+=density;
      }
      lit*=path*.00052*pow(sunward,5.);
      beam*=path*.00052;
    }
    gl_FragColor=vec4(occ,lit,beam,clamp(log2(max(.2,z)+1.)*.1,0.,1.));
  }`)
 const lights=shader(`
  vec3 gather(vec2 p){
    vec3 c=texture2D(picture,p).rgb;
    return c*c*smoothstep(.61,.985,luma(c));
  }
  void main(){
   vec2 a=pixels*vec2(1.26,1.26),b=vec2(-a.x,a.y);
   vec3 c=gather(uv0+a)+gather(uv0-a)+gather(uv0-b)+gather(uv0+b);
   gl_FragColor=vec4(.25*c,1.);
  }`)
 const blur=shader(`
  void main(){
    vec3 sum=.227027*texture2D(lightMap,uv0).rgb;
    sum+=.316216*(texture2D(lightMap,uv0+kernel*1.384615).rgb+texture2D(lightMap,uv0-kernel*1.384615).rgb);
    sum+=.070270*(texture2D(lightMap,uv0+kernel*3.230769).rgb+texture2D(lightMap,uv0-kernel*3.230769).rgb);
    gl_FragColor=vec4(sum,1.);
  }`)
 const finish=shader(Panes.frag+`
  vec4 tap(vec2 d,float z){
    vec4 f=texture2D(fogPass,uv0+d*pixels);
    float w=1./(1.+abs(f.a-z)*62.);
    return vec4(f.rgb*w,w);
  }
  void main(){
    vec2 q=uv0;
    float dist=rangeAt(q);
    float depth=clamp(log2(dist+1.)*.1,0.,1.);
    vec4 med=tap(vec2(0.),depth)*1.75+tap(vec2(1.64,1.64),depth)+tap(vec2(-1.64,-1.64),depth)
       +tap(vec2(-1.64,1.64),depth)+tap(vec2(1.64,-1.64),depth);
    vec3 field=med.rgb/med.a;
    vec3 color=texture2D(picture,q).rgb;
    vec2 a=pixels*vec2(.89,.89),b=vec2(-a.x,a.y);
    vec3 soft=.25*(texture2D(picture,q+a).rgb+texture2D(picture,q-a).rgb+texture2D(picture,q+b).rgb+texture2D(picture,q-b).rgb);
    float distant=smoothstep(90.,460.,dist)*(1.-step(2900.,dist));
    color+=clamp(color-soft,-.095,.095)*(.265-distant*.63);
    // A small aperture-based circle of confusion in the showcase only.
    // Far samples cannot blur the tug rails or the live HUD.
    if(focus>1.&&dist>focus*1.42){
      vec3 blend=color; float total=1.;
      float radius=clamp((1.-focus/dist)*.0034*fovScale,0.,6.6);
      vec2 turn=vec2(.75,.66144);
      for(int j=0;j<14;j++){
       float f=(float(j)+.5)/14.;
       vec2 tap=q+turn*sqrt(f)*pixels*radius;
       vec3 v=texture2D(picture,tap).rgb;
       float weight=(1.+luma(v)*luma(v)*1.64)*smoothstep(focus*1.22,focus*1.65,rangeAt(tap));
       blend+=v*weight;total+=weight;
       turn=mat2(-.737,.676,-.676,-.737)*turn;
      }
      color=mix(color,blend/total,.86*smoothstep(focus*1.42,focus*2.,dist));
    }
    float dusk=night(),value=luma(color);
    color*=1.-field.r*(1.-smoothstep(.66,1.,value))*.94;
    vec2 line=sunScreen.xy-q;
    float r=length(line*vec2(pixels.y/pixels.x,1.));
    vec3 gold=mix(vec3(1.,.944,.83),vec3(1.,.646,.312),mood.y);
    float shine=sunScreen.z*(1.-dusk);
    float scatter=max(0.,field.g-.16*field.b)*(.256+.373*mood.y);
    vec3 veil=vec3(.71,.824,.92)*.063*field.b+gold*scatter;
    vec3 hot=texture2D(lightMap,q).rgb;
    float flare=0.;
    if(shine>.001){
      float k=interleave();
      for(int i=0;i<10;i++){
        vec2 p=q+line*((float(i)+k)*.054);
        float l=luma(texture2D(lightMap,p).rgb);
        flare+=l*l;
      }
      vec2 delta=line*vec2(pixels.y/pixels.x,1.);
      float sunEnergy=smoothstep(.53,.93,luma(texture2D(lightMap,sunScreen.xy).rgb));
      float theta=atan(delta.y,delta.x);
      float blade=pow(abs(cos(theta*5.+.4)),27.)*exp(-27.*r);
      veil+=gold*(.024*flare+exp(-r*7.)*.082+.234*blade*sunEnergy)*shine*exp(-r*.97);
      vec2 optical=q-.5+(sunScreen.xy-.5)*.39;
      float ghost=exp(-dot(optical,optical)*581.);
      veil+=vec3(.056,.102,.083)*ghost*sunEnergy*shine;
    }
    color=clamp(color,0.,1.);
    // Cool shaded iron, warm highlights, and a smooth rolloff into white.
    float mid=smoothstep(.155,.759,value);
    color=mix(color,color*color*(3.-2.*color),.306-.151*dusk);
    color*=mix(vec3(.865,.992,1.045),vec3(1.069,1.017,.946),mid);
    color=mix(vec3(luma(color)),color,1.044-.085*mood.y);
    color+=vec3(.014,.023,.029)*(1.-mid);
    color+=(1.-color)*min(vec3(.88),veil+hot*(.34+.18*dusk));
    if(paneSize.w>.5)color=refractGlass(color,q,dist);
    vec2 lens=q-.5;
    float edge=dot(lens,lens);
    color*=1.-(.338*edge+.344*edge*edge)*(1.-.82*smoothstep(.71,.96,value));
    color+=(interleave()-.5)*.007;
    gl_FragColor=vec4(color,1.);
  }`)
 const sheet=new T.Mesh(new T.PlaneGeometry(2,2),finish)
 sheet.frustumCulled=false;scene2.add(sheet)
 let full,half,ping,pong,blocked=false
 function release(){
  Panes.release()
  full?.dispose();half?.dispose();ping?.dispose();pong?.dispose()
  full=half=ping=pong=null
  un.picture.value=un.depthImage.value=un.fogPass.value=un.lightMap.value=null
 }
 function allocate(w,h){
  release()
  full=new T.WebGLRenderTarget(w,h,{samples:Math.min(renderer.capabilities.maxSamples,4),depthTexture:new T.DepthTexture(w,h,T.UnsignedIntType)})
  // With the bundled Three r160 this flag selects the same display transform as
  // a direct canvas draw. Store those already encoded values in ordinary RGBA8.
  full.isXRRenderTarget=true;full.texture.colorSpace=T.SRGBColorSpace;full.texture.internalFormat='RGBA8'
  half=new T.WebGLRenderTarget(Math.floor(w/2),Math.floor(h/2),{depthBuffer:false})
  ping=new T.WebGLRenderTarget(Math.floor(w/4),Math.floor(h/4),{depthBuffer:false})
  pong=ping.clone()
  un.picture.value=full.texture;un.depthImage.value=full.depthTexture;un.fogPass.value=half.texture
  un.pixels.value.set(1/w,1/h)
  renderer.setRenderTarget(full)
  const gl=renderer.getContext()
  blocked=gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE
  renderer.setRenderTarget(null)
  if(blocked)release()
 }
 function pass(out,shader){
  sheet.material=shader;renderer.setRenderTarget(out);renderer.render(scene2,ortho)
 }
 function render(){
  if(lastTier!==2||blocked||!renderer.capabilities.isWebGL2){
   if(full)release()
   return false
  }
  if(activeCamera!==camera)return false
  renderer.getDrawingBufferSize(size);renderer.getSize(logical);renderer.getViewport(vp)
  const w=size.x,h=size.y
  if(w<48||h<48)return false
  if(!full||w!==full.width||h!==full.height)allocate(w,h)
  if(!full)return false
  const ratio=renderer.getPixelRatio()
  full.viewport.copy(vp).multiplyScalar(ratio).floor()
  try{
    renderer.setRenderTarget(full);renderer.render(scene,camera)
    un.viewRect.value.set(vp.x/logical.x,vp.y/logical.y,vp.z/logical.x,vp.w/logical.y)
    un.planes.value.set(camera.near,camera.far)
    un.focus.value=home.open?camera.position.distanceTo(player.position):0
    un.inv.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse)
    un.eyeWorld.value.copy(camera.position)
    un.fovScale.value=vp.w*ratio*camera.projectionMatrix.elements[5]*.5
    un.shadowPic.value=sun.shadow.map?.texture||null;un.keyProject.value.copy(sun.shadow.matrix)
    sunPos.copy(camera.position).addScaledVector(W.sunDir.value,360).project(camera)
    const sx=(vp.x+(sunPos.x*.5+.5)*vp.z)/logical.x
    const sy=(vp.y+(sunPos.y*.5+.5)*vp.w)/logical.y
    const v=sunPos.z>1||sunPos.z<0||cameraView==='bridge'?0:
      Math.max(0,1-4*Math.max(0,Math.abs(sunPos.x)-.93,Math.abs(sunPos.y)-.93))
    un.sunScreen.value.set(sx,sy,v)
    Panes.render()
    pass(half,air);pass(ping,lights)
    un.lightMap.value=ping.texture;un.kernel.value.set(1.63/ping.width,0);pass(pong,blur)
    un.lightMap.value=pong.texture;un.kernel.value.set(0,1.63/ping.height);pass(ping,blur)
    un.lightMap.value=ping.texture
    renderer.setViewport(0,0,logical.x,logical.y)
    pass(null,finish)
    return true
  } finally{renderer.setRenderTarget(null);renderer.setViewport(vp)}
 }
 return {render}
})()

;// The yard is visual scenery. All world distances are metres, with Y up.
// Only instantiate on serviced land, leaving the quay edge and crew paths clear.
window.Yard=(()=>{
 const T=THREE, waterU=water.material.uniforms, turn=Math.PI*2
 const seeded=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 let old,tier,root,harbor,batches,canvas,labels,animateWind
 // One deterministic cutout atlas. Reuse it across districts. Branches, twigs
 // and clusters are nested, keeping gaps in the crowns for backlighting.
 function foliage(){
  const rng=seeded(528),c=document.createElement('canvas')
  c.width=1024;c.height=512
  const g=c.getContext('2d')
  for(let tree=0;tree<2;tree++){
   const cx=tree*512+256
   g.save();g.beginPath();g.rect(cx-253,3,506,506);g.clip()
   const clusters=[]
   function fork(x,y,a,len,w,n){
    const X=x+Math.sin(a)*len,Y=y-Math.cos(a)*len
    if(!n){clusters.push([X,Y]);return}
    g.strokeStyle='#706450';g.lineWidth=w;g.lineCap='round'
    g.beginPath();g.moveTo(x,y);g.quadraticCurveTo((x+X)*.5+(rng()-.5)*w,(y+Y)*.5,X,Y);g.stroke()
    for(let j=-1;j<=1;j++)fork(X,Y,a*.58+j*.84+(rng()-.5)*.53,len*(.63+rng()*.146),w*.53,n-1)
   }
   fork(cx,498,tree?.048:-.028,tree?119:143,15,4)
   clusters.sort((a,b)=>a[1]-b[1])
   for(const [x,y] of clusters){
    if(rng()<.19)continue
    const shade=.37+.36*rng()+.24*(1-y/500)
    const spread=27+26*rng()
    for(let k=0;k<42;k++){
     const t=rng()*turn,r=Math.sqrt(rng()),rx=x+r*Math.sin(t)*spread,ry=y+r*Math.cos(t)*spread
     const color=Math.floor(shade*(132+84*rng()-r*Math.cos(t)*54))
     g.fillStyle='rgb('+[color,color,Math.round(.94*color)].join(',')+')'
     g.beginPath();g.ellipse(rx,ry,4+rng()*7,3+4*rng(),rng()*turn,0,turn);g.fill()
     for(let i=0;i<3;i++){
      const a=rng()*turn
      g.beginPath();g.ellipse(rx+Math.cos(a)*11,ry+Math.sin(a)*9,3.95,1.95,a,0,turn);g.fill()
     }
    }
   }
   g.restore()
  }
  return c
 }
 function placards(){
  const c=document.createElement('canvas')
  c.width=512;c.height=2048
  const g=c.getContext('2d')
  for(let n=0;n<16;n++){
   g.save();g.translate(0,n*128)
   if(n>=8){
    g.fillStyle='#d3c7a8';g.fillRect(0,0,512,128)
    g.fillStyle='#263435'
    if(n===15){
     g.fillStyle='#bd8b43';g.fillRect(0,0,512,128)
     g.fillStyle='#222421'
     for(let i=-1;i<=5;i++){
      g.beginPath();g.moveTo(i*96,0);g.lineTo(i*96+46,0)
      g.lineTo(i*96+125,128);g.lineTo(i*96+79,128);g.fill()
     }
    }else{
     g.font='900 98px Arial';g.textAlign='left';g.fillText('QC – 0'+(n-7),22,99,378)
     g.fillStyle='#aa3727';g.fillRect(428,0,21,128);g.fillRect(461,0,28,128)
    }
    g.restore();continue
   }
   g.fillStyle=n<4?'#164049':'#253339';g.fillRect(0,0,512,128)
   g.fillStyle=n<4?'#eeb457':'#c15a31';g.fillRect(6,6,106,116)
   g.fillStyle='#13252a';g.font='900 71px Arial';g.textAlign='center'
   g.fillText('0'+(n%4+1),59,89)
   g.fillStyle='#fff5d4';g.font='900 52px Arial';g.textAlign='left'
   g.fillText(n<4?'FISH MARKET':['WORKSHOP','COLD STORE','TERMINAL','SHIP REPAIR'][n-4],133,83,363)
   for(let k=0;k<2;k++)g.fillRect(132,18+k*89,360,3)
   g.restore()
  }
  return c
 }
 // Freight side, door end, wood crate and bridge girder. The neutral
 // channels modulate the supplied paint. Markings keep their own colour.
 let panels
 function freightPaint(){
  if(panels)return panels
  const c=document.createElement('canvas'),g=c.getContext('2d'),r=seeded(3268)
  c.width=1024;c.height=768
  const box=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)}
  const tint=v=>'rgb('+[v,v,v].join(',')+')'
  function bevel(x,y,w,h){
   box(x+1,y+2,w,h,'#272727');box(x,y,w,h,'#c0c0c0')
   box(x+1,y+1,w-2,h-2,'#898989')
  }
  function rivet(x,y){
   box(x-3,y-2,6,7,'#424242');box(x-2,y-3,4,6,'#c5c5c5')
  }
  function caution(x,y,w,h){
   box(x,y,w,h,'#e0a13c')
   for(let i=1;i<w-11;i+=16){
    g.fillStyle='#21252b';g.beginPath();g.moveTo(i+x,y);g.lineTo(i+x+8,y)
    g.lineTo(i+x+13,y+h);g.lineTo(i+x+5,y+h);g.fill()
   }
  }
  box(0,0,1024,768,'#808080')
  // Rolled trapezoidal sheet with short, unpressed end margins.
  for(let i=0;i<39;i++){
   const x=23+i*25
   box(x,18,15,220,'#535353');box(x+3,15,14,226,'#6e6e6e')
   box(x+15,19,3,218,'#ababab')
  }
  for(const y of [1,243])bevel(1,y,1021,11)
  for(const x of [3,1004]){
   bevel(x,1,16,252)
   for(const y of [5,243])box(x+4,y,9,7,'#252526')
  }
  box(173,36,176,47,'#235159')
  g.font='bold 33px Arial';g.fillStyle='#ede7ca';g.fillText('SEAMARK',185,70,132)
  for(let j=0;j<3;j++)box(319+8*j,45,5,29,'#eec04d')
  caution(885,23,96,13)
  for(let i=0;i<3;i++)box(920,42+i*6,58-i*8,3,'#e6debc')
  // Hinged doors, black seals, locking rods and the cam handles.
  box(0,256,256,256,'#373737')
  for(const x of [7,130]){
   bevel(x,264,119,237)
   for(let i=0;i<4;i++){
    const y=275+i*54
    box(x+7,y,105,45,'#585858');box(x+9,y+2,101,41,'#838383')
    box(x+9,y+42,101,2,'#aaaaaa')
    bevel(x===7?0:238,y,18,9)
   }
   for(const u of [x+21,x+94]){
    box(u,262,7,241,'#33363b');box(u,263,4,239,'#a7aea5')
    for(let j=0;j<=3;j++)bevel(u-3,270+j*72,11,10)
    box(u,430,u<x+36?27:-27,4,'#e4d5b3')
   }
  }
  box(170,288,43,24,'#e8dfbc');box(170,314,43,8,'#a33216')
  caution(41,341,48,12)
  // Quarter-sawn boards, nail heads, spring clips and polyester straps.
  for(let i=0;i<7;i++){
   const y=257+i*36
   box(257,y,254,35,tint(118+26*r()))
   for(let j=0;j<18;j++)box(257+r()*145,y+r()*34,35+r()*73,1,tint(91+68*r()))
  }
  for(const x of [260,488]){
   bevel(x,260,19,249)
   for(const y of [269,495])rivet(x+9,y)
  }
  for(const x of [305,449]){
   box(x,256,12,256,'#24343a');box(x+1,256,2,256,'#586562')
   box(x-3,383,18,24,'#8e8c77');box(x+1,387,11,12,'#2b302b')
  }
  box(332,294,90,61,'#f2e4c4')
  g.font='bold 24px monospace';g.fillStyle='#292e2c';g.fillText('UP ↑ ↑',337,321,78)
  for(let k=0;k<32;k++)box(339+2.37*k,328,1+r()*1.3,16,'#1d2728')
  // Flanges and a rolled splice plate. Rust spreads below the bolt rows.
  for(const y of [514,743])bevel(0,y,1024,21)
  for(const x of [7,506,997]){
   bevel(x,530,20,218)
   for(let y=543;y<742;y+=29){
    box(x+6,y+1,7,8+r()*43,'#7c432791')
    rivet(x+10,y)
   }
  }
  for(let i=0;i<4600;i++){
   const x=r()*1024,y=r()*768
   g.globalAlpha=.07+.33*r()
   box(x,y,1+3*r(),.4+1.23*r(),r()<.41?'#5e331b':'#cecbc1')
  }
  g.globalAlpha=1
  panels=new T.CanvasTexture(c);panels.flipY=false;panels.anisotropy=4
  return panels
 }
 // The original quay builder flattens its boxes by paint colour. Recover
 // the face coordinates only for rectangular panels with known dimensions.
 // A 4-byte attribute replaces a separate decal pass and thousands of meshes.
 function classify(o){
  const g=o.geometry
  if(!g||g.index||o.isInstancedMesh||g.attributes.yardSheet)return
  const p=g.attributes.position?.array
  if(!p||!p.length)return
  let a=null
  for(let n=0;n+17<p.length;n+=18){
   const h=Math.hypot(p[n+3]-p[n],p[n+4]-p[n+1],p[n+5]-p[n+2])
   const w=Math.hypot(p[n+6]-p[n],p[n+7]-p[n+1],p[n+8]-p[n+2])
   const u=Math.round(w*100),v=Math.round(h*100)
   let type=0,repeat=1,flip=false
   if(v===255||v===257){
    if(u===1200||u===760)type=1
    if(u===250||u===750)type=2
    if(u===750)repeat=3
   }else if(v===130&&(u===200||u===300))type=3
   else if((v===300&&u===3600)||(v===230&&u===2000)||(v===110&&u===5000)){
    type=4;repeat=Math.round(w/9.2)
   }else if(v>1420&&(u===160||u===170||u===100)){
    type=4;flip=true;repeat=Math.round(h/5.9)
   }
   if(!type)continue
   if(!a)a=new Uint8Array(g.attributes.position.count*4)
   for(let i=0,k=n/3*4;i<6;i++,k+=4){
    const x=i===2||i===4||i===5,y=i===1||i===3||i===4
    a[k]=+(flip?y:x);a[k+1]=+(flip?x:y);a[k+2]=type;a[k+3]=repeat
   }
  }
  if(a)g.setAttribute('yardSheet',new T.Uint8BufferAttribute(a,4))
 }
 function coatSteel(m,steel=false,detail=0){
  if(!m?.isMeshStandardMaterial||m.userData.rolledSteel)return
  m.userData.rolledSteel=true
  const mask=m.onBeforeCompile,high=tier===2
  m.customProgramCacheKey=()=>'quay-plating-6-'+Number(steel)+'-'+Number(high)+'-'+detail
  m.onBeforeCompile=(sh,r)=>{
   mask.call(m,sh,r)
   sh.uniforms.yardNoise=waterU.grain
   if(high){
    const paint=window.Baylight.paint
    sh.uniforms.yardOxide={value:paint.oxidized||paint.quay}
    sh.uniforms.yardNormal={value:paint['steel-n']||paint['apron-normal']}
    sh.uniforms.yardRoad={value:paint.asphalt||paint.apron}
    sh.uniforms.yardSun=waterU.sunDir
    sh.uniforms.yardTint=waterU.solarTone
    if(detail)sh.uniforms.yardAtlas={value:freightPaint()}
   }
   const defines=(steel?'#define YARD_GIRDER 1\n':'')+(high?'#define YARD_PATINA 1\n':'')+
    (detail?'#define YARD_SHEET 1\n':'')+(detail===2?'#define YARD_BOX 1\n':'')
   sh.vertexShader=defines+`
    varying vec3 yardP;
    #ifdef YARD_SHEET
     varying vec4 faceUV;
     #ifndef YARD_BOX
      attribute vec4 yardSheet;
     #endif
    #endif
    `+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    vec4 yp=vec4(position,1.);
    #ifdef USE_INSTANCING
     yp=instanceMatrix*yp;
    #endif
    yardP=(modelMatrix*yp).xyz;
    #ifdef YARD_BOX
     vec3 sizeYard=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
     float kind=0.;
     if(abs(sizeYard.x-1.85)<.003&&abs(sizeYard.z-2.06)<.003)kind=3.;
     if(abs(sizeYard.x-.91)<.003&&abs(sizeYard.z-1.23)<.003)kind=3.;
     if(abs(sizeYard.x-5.15)<.01&&abs(sizeYard.z-4.15)<.01&&abs(normal.y)<.2)kind=5.;
     faceUV=vec4(uv.x,1.-uv.y,kind,1.);
    #elif defined(YARD_SHEET)
     faceUV=yardSheet;
    #endif`)
   sh.fragmentShader=defines+`
    varying vec3 yardP;
    uniform sampler2D yardNoise;
    #ifdef YARD_PATINA
     uniform sampler2D yardOxide,yardNormal,yardRoad;
     uniform vec3 yardSun,yardTint;
    #endif
    #ifdef YARD_SHEET
     varying vec4 faceUV;
     uniform sampler2D yardAtlas;
    #endif
    `+sh.fragmentShader
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     float above=yardP.y-2.86;
     vec2 cladding=vec2(yardP.x+yardP.z,above);
     vec3 grit=texture2D(yardNoise,cladding*.037).rgb;
     vec3 runoff=texture2D(yardNoise,cladding*vec2(.045,.0022)).rgb;
     float wall=smoothstep(.1,1.25,above);
     float wet=1.-smoothstep(-.48,1.35,above+.35*runoff.g);
     float uRib=cladding.x*2.64;
     float ribs=(1.-smoothstep(.12,.24,abs(fract(uRib)-.5)))*(1.-smoothstep(.2,.7,fwidth(uRib)));
     float panel=abs(fract((cladding.x+.82)*.281)-.5);
     float panelJoin=1.-smoothstep(.0,.011+fwidth(cladding.x)*.24,panel);
     float salt=smoothstep(.57,.86,grit.r*.45+runoff.g*.55);
     #ifdef YARD_GIRDER
      float coat=1.;
     #else
      float coat=smoothstep(1.33,2.3,diffuseColor.r/max(.015,diffuseColor.g));
     #endif
     float cab=0.;
     #ifdef YARD_SHEET
      float indexYard=faceUV.z;
      if(indexYard>.5&&indexYard<4.5){
       vec2 addr=vec2(fract(faceUV.x*faceUV.w),faceUV.y);
       vec2 stepFace=vec2(1024.,256.);
       vec2 offset=vec2(.0);
       if(indexYard>3.5)offset.y=512.;
       else if(indexYard>1.5){
        stepFace.x=256.;
        offset=vec2(indexYard>2.5?256.:.0,256.);
       }
       float hideMark=step(.358,fract(dot(diffuseColor.rgb,vec3(4.93,7.4,13.246))));
       if(indexYard<1.5&&hideMark>.5&&addr.y>.118&&addr.y<.36)addr.y+=.36;
       vec2 uvF=(offset+vec2(1.5)+(stepFace-3.)*addr)/vec2(1024.,768.);
       vec3 steelPrint=texture2D(yardAtlas,uvF).rgb;
       float label=smoothstep(.043,.138,max(abs(steelPrint.r-steelPrint.b),abs(steelPrint.g-steelPrint.b)));
       float tint=clamp(steelPrint.g*1.86,.14,1.83);
       diffuseColor.rgb=mix(diffuseColor.rgb*tint,steelPrint*steelPrint,label);
       coat=1.;
       float edgeY=min(faceUV.y,1.-faceUV.y);
       diffuseColor.rgb*=.73+.27*smoothstep(.01,.136,edgeY);
      }
      cab=step(4.5,indexYard);
     #endif
     diffuseColor.rgb*=clamp(.753+grit.g*.258+runoff.b*.199-wall*(1.-coat)*(.23*ribs+.24*panelJoin),.38,1.22);
     #ifdef YARD_PATINA
      float nearYard=1.-smoothstep(74.,191.,length(vViewPosition));
      vec2 deckUV=yardP.xz*mat2(.201,-.095,.117,.203);
      vec2 steelUV=vec2(yardP.x+.746*yardP.z,above+.074*yardP.z)*vec2(.143,.176);
      vec3 slopeY=cross(dFdx(yardP),dFdy(yardP));
      float yardH=abs(slopeY.y)/max(.000000001,length(slopeY));
      steelUV=mix(steelUV,deckUV,smoothstep(.76,.91,yardH));
      vec3 ox=texture2D(yardOxide,steelUV).rgb;
      float orange=smoothstep(.128,.371,ox.r-ox.b+.25*(runoff.r-.44));
      float pit=smoothstep(.465,.712,ox.r*.67+grit.b*.147+runoff.g*.28);
      float seamAge=1.-smoothstep(.021,.075,abs(fract(above*.327)-.5));
      float rust=(orange*(.152+.71*pit)+salt*(.076+.341*seamAge))*nearYard*(1.-cab);
      float chalk=.884+.314*(ox.g-.17)+.233*(runoff.r-.45);
      diffuseColor.rgb*=mix(1.,clamp(chalk,.71,1.23),nearYard*.83);
      vec3 exposed=mix(vec3(.24,.094,.044),vec3(.068,.038,.023),pit);
      diffuseColor.rgb=mix(diffuseColor.rgb,exposed,rust*(.208+.571*coat));
      roughnessFactor=clamp(.512+.15*rust+.176*grit.b-.11*ox.b,.384,.887);
      // Soot collects at foundations. Lower damp masonry has an irregular
      // green tide mark. Keep the working deck reflective after rain.
      float algae=1.-smoothstep(.014,1.01,yardP.y-.61*runoff.b-.211*grit.r);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.025,.069,.049),algae*.56);
      float wash=smoothstep(.281,.634,ox.r+.392*grit.r-.089*runoff.g);
      float areaMask=yardH*(1.-smoothstep(.11,.49,abs(above)))*(1.-smoothstep(.236,.467,diffuseColor.g));
      float surface=texture2D(yardNoise,deckUV*.00382).g;
      float puddle=smoothstep(.33,.682,surface-.14*grit.b+.17*ox.r);
      vec3 paving=texture2D(yardRoad,deckUV*.71).rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.108,.126,.135)*(.282+1.96*paving+.23*surface),areaMask);
      wash=mix(wash,puddle,.94*areaMask);
      wet=mix(wet,wet*(.28+.64*wash),yardH);
      wet=mix(wet,.21+.77*puddle,areaMask);
      float seamY=abs(fract((yardP.x+yardP.z)*.228)-.5);
      diffuseColor.rgb*=1.-.228*(1.-smoothstep(.003,.022,seamY))*(1.-yardH)*wet;
     #endif
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.15,.064,.023),salt*.139*wall);
     diffuseColor.rgb*=1.-wet*.44;
     roughnessFactor=mix(clamp(roughnessFactor-.089*grit.b-.321*wet,.176,.93),.166,cab);`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
     #ifdef YARD_PATINA
      vec2 flaked=texture2D(yardNormal,steelUV).rg-.5;
      vec3 steelScars=vec3(flaked.x,flaked.y,flaked.y-.1*flaked.x)*(1.-.891*areaMask*wet);
      normal=normalize(normal+mat3(viewMatrix)*steelScars*(.139+.14*rust)*nearYard*(1.-cab));
     #endif`)
    .replace('#include <opaque_fragment>',`
     #ifdef YARD_PATINA
      vec3 eye=normalize(vViewPosition);
      vec3 reflected=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
      float rim=pow(1.-clamp(dot(eye,normal),0.,1.),3.);
      float gleam=pow(max(.0,dot(reflected,yardSun)),34.);
      float dayShift=smoothstep(.02,.108,yardSun.y);
      vec3 sheen=mix(vec3(.168,.271,.299),vec3(.075,.17,.306),smoothstep(.0,.288,reflected.y));
      sheen+=yardTint*gleam*1.33;
      sheen*=.16+.84*dayShift;
      outgoingLight+=sheen*(.012+.14*rim)*(.27+.633*wet+.231*coat);
      #ifdef YARD_BOX
       if(cab>.5){
        float inner=smoothstep(.72,.99,faceUV.y)+.92*(1.-smoothstep(.05,.131,faceUV.y));
        vec3 windowGlow=vec3(1.,.37,.081)*inner*(.036+.47*(1.-dayShift));
        outgoingLight=mix(outgoingLight,sheen*(.462+.57*rim)+windowGlow,.878);
       }
      #endif
     #endif
     #include <opaque_fragment>`)
  }
  m.needsUpdate=true
 }
 function finishHarbor(){
  if(!harbor||batches===harbor.children.length)return
  batches=harbor.children.length
  for(const m of harbor.children){
   if(m.material?.userData.rolledSteel)continue
   if(tier===2)classify(m)
   coatSteel(m.material,false,m.geometry?.attributes.yardSheet?1:0)
  }
 }
 function furnish(l,q){
  const r=seeded((l.stageNo||1)*32543)
  const lot=new T.Object3D(),item=new T.Object3D()
  const steel=[],lit=[],plants=[],plates=[],poles=[],pools=[],tires=[],hoops=[],flags=[]
  const gray=0x59615d,ink=0x27343b,rust=0xa04c2b,trim=0xd2c7a9,safety=0xe5a742
  const sit=(x,y,z,a=0,scale=1)=>{
   lot.position.set(x,y,z);lot.rotation.set(0,a,0);lot.scale.setScalar(scale);lot.updateMatrix()
  }
  const put=(array,col)=>{
   item.updateMatrix()
   array.push([new T.Matrix4().multiplyMatrices(lot.matrix,item.matrix),col])
  }
  function box(x,y,z,w,h,d,color,emission=false){
   item.position.set(x,y,z);item.rotation.set(0,0,0);item.scale.set(w,h,d);put(emission?lit:steel,color)
  }
  const up=new T.Vector3(0,1,0),v=new T.Vector3()
  function beam(x,y,z,a,b,c,width,color){
   item.position.set((x+a)*.5,(y+b)*.5,(z+c)*.5)
   v.set(a-x,b-y,c-z)
   item.scale.set(width,v.length(),width)
   item.quaternion.setFromUnitVectors(up,v.normalize());put(poles,color)
  }
  function panel(x,y,z,w,h,a,id){
   item.position.set(x,y,z);item.rotation.set(0,a,0);item.scale.set(w,h,1);put(plates,id)
  }
  function pool(x,z,size){
   item.position.set(x,2.876,z);item.rotation.set(-Math.PI*.5,0,0);item.scale.set(size,size,1);put(pools,0)
  }
  // Vertically lit post, conduits, enamel loading-bay ID and shielded striplight.
  function gantrySign(x,y,z,k){
   box(x,y,z,7.1,1.89,.25,ink)
   panel(x,y,z+.155,6.9,1.74,0,k)
   box(x,y+1,z+.11,7.31,.15,.67,gray)
   box(x,y+.92,z+.335,5.74,.08,.15,0xffd991,true)
  }
  // Small details are instanced. Cross braces use square struts and
  // ladder cages use one reusable bent tube rather than individual rungs.
  const rubber=0x1c2326,wire=0x3e4345,orange=0xbf522f
  function strut(x,y,z,a,b,c,d,col=wire){
   item.position.set((x+a)*.5,(y+b)*.5,(z+c)*.5)
   v.set(a-x,b-y,c-z);item.scale.set(d,v.length(),d)
   item.quaternion.setFromUnitVectors(up,v.normalize());put(steel,col)
  }
  function cage(X,Z,base,h,dx=0,dz=0){
   for(const side of [-1,1]){
    strut(X,base,Z+.46*side,X+dx,base+h,Z+dz+.46*side,.09,safety)
    strut(X+.63,base+1.58,Z+.34*side,X+dx+.63,base+h,Z+dz+.34*side,.063,trim)
   }
   strut(X+.83,base+1.58,Z,X+dx+.83,base+h,Z+dz,.07,safety)
   const count=Math.ceil(h/2.15)
   for(let i=1;i<=count;i++){
    const u=i/count
    item.position.set(X+.25+dx*u,base+h*u,Z+dz*u)
    item.rotation.set(Math.PI/2,0,-Math.PI/2)
    item.scale.set(1,1,1)
    put(hoops,i%2?safety:trim)
   }
  }
  function rail(x0,x1,h,z){
   box((x0+x1)/2,h,z,x1-x0,.18,.74,wire)
   for(const dy of [.6,1.09])box((x0+x1)/2,h+dy,z,x1-x0,.08,.081,safety)
   const count=Math.ceil((x1-x0)/3)
   for(let i=0;i<=count;i++)box(x0+(x1-x0)*i/count,h+.53,z,.084,1.11,.084,trim)
  }
  function marker(x,y,z,side,id,w=5.5){
   const h=w*.25
   box(x,y,z,w+.15,h+.16,.14,ink)
   panel(x,y,z+side*.093,w,h,side<0?Math.PI:0,id)
  }
  function drum(x,y,z,r,d){
   beam(x,y,z-d/2,x,y,z+d/2,r*1.67,wire)
   for(const side of [-1,1]){
    const u=side*d*.5
    beam(x,y,z+u,x,y,z+u+.14*side,2.05*r,safety)
    beam(x,y,z+u+.14*side,x,y,z+u+.24*side,.79*r,ink)
   }
   for(let i=-2;i<=2;i++)beam(x,y,z+i*d*.162-.03,x,y,z+i*d*.162+.03,r*1.74,0x151b20)
  }
  function light(x,y,z){
   box(x,y,z,.93,.61,.96,ink)
   box(x,y-.34,z,.82,.14,.86,0xffe0aa,true)
  }
  function pennant(x,y,z){
   beam(x,y,z,x,y+4.1,z,.119,trim)
   beam(x,y+4.1,z,x,y+4.28,z,.22,orange)
   flags.push(new T.Vector3(x,y+3.63,z).applyMatrix4(lot.matrix))
  }
  function runningGear(x,y,z){
   box(x,y+.77,z,3.45,1.02,2.14,gray)
   box(x,y+1.44,z,3.31,.32,1.83,orange)
   for(const k of [-1,1]){
    beam(x+.96*k,y+.52,z-1.21,x+.96*k,y+.52,z+1.21,1.07,rubber)
    box(x+1.69*k,y+.96,z,.23,.32,2.25,safety)
   }
  }
  // Electrical supply on sliding saddles outside the rail. Loops are
  // carried by the steelwork and cannot swing into the shipping channel.
  function festoon(x,y,z,count,pitch){
   for(let i=0;i<count;i++){
    const u=x+i*pitch,drop=pitch*(.49+.061*(i%4))
    box(u,y-.12,z,.36,.33,.26,wire)
    box(u,y-.235,z,.379,.084,.277,safety)
    strut(u,y-.22,z,u+.21*pitch,y-drop,z,.074,rubber)
    strut(u+.21*pitch,y-drop,z,u+.48*pitch,y-drop-.17,z,.074,rubber)
    strut(u+.48*pitch,y-drop-.17,z,u+.79*pitch,y-drop+.035,z,.074,rubber)
    strut(u+.79*pitch,y-drop+.035,z,u+pitch,y-.22,z,.074,rubber)
   }
   box(x+count*pitch,y-.12,z,.36,.33,.26,wire)
  }
  // Gear housing with intake slots and two ducts.
  function cabMotor(x,y,z,s){
   box(x,y+.13,z,3.1,.26,1.91,wire)
   box(x,y+.94,z,2.87,1.42,1.73,orange)
   box(x,y+1.68,z,3.02,.19,1.85,ink)
   box(x-.42,y+.97,z+s*.884,1.39,1.04,.13,rubber)
   for(let j=0;j<5;j++)box(x-.42,y+.58+j*.19,z+s*.97,1.38,.073,.114,gray)
   for(const dx of [.55,1.1])beam(x+dx,y+.12,z+s*.89,x+dx,y+1.6,z+s*.89,.125,trim)
  }
  function cradle(x,y,z){
   // Fork openings between three hardwood runners.
   for(const i of [-1,0,1])box(x+i*.878,y+.103,z,.174,.163,2.17,0x69523b)
   for(const i of [-1,0,1])box(x,y+.204,z+i*.785,1.99,.089,.43,0xa78355)
  }
  function freight(x,y,z,h,col){
   box(x,y+h*.5,z,1.85,h,2.06,col)
   for(const s of [-1,1]){
    box(x,y+h-.047,z+s*1.027,1.89,.099,.087,0x997341)
    box(x,y+.054,z+s*1.027,1.89,.104,.087,0x876641)
    box(x+.55*s,y+h+.007,z,.089,.023,2.06,0x334143)
   }
  }
  // The portal cranes in the repair yards use their original span, trolley
  // and footings. The unloaded block is locked high in the crosshead.
  let craneID=0
  if(q===2)for(const f of l.facilities){
   if(f.type!=='crane'||l.theme===0)continue
   sit(f.x,2.9,f.y,-f.h)
   const id=8+(craneID++%7)
   if(l.theme===2){
    for(const side of [-1,1]){
     const z=side*9
     rail(-23.91,11.94,28.58,z+side*.9)
     for(const h of [25.58,28.39])box(-6,h,z,36.21,.17,2.45,0x793623)
     marker(-5.2,27,z+side*1.09,side,id,5.96)
     marker(-21.67,27,z+side*1.09,side,15,3.55)
     light(-22.6,25.21,z);light(10.4,25.21,z)
     for(let i=-21;i<=11;i+=4)box(i,26.98,z+side,.16,2.82,.25,0x993d2a)
     for(const k of [-1,1]){
      runningGear(k*8,.12,z)
      strut(k*8.52,.5,z+side*.83,k*4.55,25.54,z+side*.83,.27,0x7c3723)
      strut(k*7.18,5.8,z,k*11.42,25.61,z,.52,orange)
      box(k*4.63,24.95,z,2.38,1.07,2.03,0x7f3525)
     }
     // Counterweight and two steel stays above the main beam.
     strut(-5.9,28.49,z,-1,34.9,z,.43,orange)
     strut(3.3,28.49,z,-1,34.9,z,.43,orange)
     strut(-23.36,28.53,z,-1,34.91,z,.135,wire)
     strut(11.49,28.53,z,-1,34.91,z,.135,wire)
     box(-1,34.91,z,1.56,.46,1.18,ink)
     box(-1,35.24,z,.31,.24,.31,0xff431b,true)
     // High block cables remain well above navigation clearance.
     for(const k of [-1,1])strut(-13.8+k*.92,26,side*5.76,-13.8+k*.61,21.36,side*4.51,.111,ink)
    }
    for(const k of [-1,1]){
     box(k*7.16,6.28,0,1.41,.83,18.11,orange)
     strut(k*7.16,6.31,9,k*4.36,25.55,-9,.34,rust)
     strut(k*7.16,6.31,-9,k*4.36,25.55,9,.34,rust)
    }
    box(-13.8,26.71,0,2.87,1.41,18.11,0x783823)
    box(-13.8,21.42,0,1.91,.63,10.49,safety)
    box(-13.8,21.06,0,1.42,.24,10.1,ink)
    for(const k of [-1,1])drum(-13.8,27.63,k*4.58,.89,3.67)
    // Operator's cabin is pre-existing. Line it with glass, metal frames,
    // a canopy and lower impact bumper instead of replacing its geometry.
    box(-19,25.14,-8,5.15,1.82,4.15,0x1c3942)
    box(-19,23.47,-8,5.4,.35,4.42,gray)
    for(const k of [-1,1]){
     for(let i=-2;i<=2;i++)box(-19+1.24*i,25.14,-8+2.11*k,.087,1.87,.088,trim)
     for(let i=-1;i<=1;i++)box(-19+2.58*k,25.14,-8+i*1.85,.089,1.87,.092,trim)
     box(-19,24.02,-8+2.07*k,4.74,.17,.16,0xedac47,true)
    }
    festoon(-9.1,25.56,-9.72,7,2.16)
    festoon(-20.6,25.56,9.72,9,2.55)
    for(const k of [-1,1]){
     cabMotor(-8.2,28.51,k*8.47,k)
     for(const i of [-1,1]){
      box(-13.8+i*.813,21.57,k*4.3,.306,.48,.419,wire)
      box(-13.8+i*.779,21.88,k*4.3,.226,.177,.309,safety)
     }
    }
    cage(8.84,9,1.5,24,-3.56)
    for(let i=0;i<52;i++)box(8.84-i*3.56/52,1.5+i*24/52,9,.09,.075,.95,trim)
    pennant(8.77,28.53,8.65)
   }else if(l.theme===1||l.theme===5){
    for(const side of [-1,1]){
     for(const k of [-1,1])runningGear(side*7,.2,k*10)
     rail(-37,9.77,37.23,side*1.72)
     marker(6,33.36,side*4.6,side,id,6.19)
     marker(0,30,side*11.27,side,15,5.72)
     light(-35.31,34.18,side*1.19)
     for(const k of [-1,1])strut(-14+k*1.72,34.56,side*1.23,-14+k*1.23,25.15,side*.72,.128,ink)
     for(const u of [-6.54,-5,-3.46])box(u,30.58,side*2.58,.108,1.61,.123,trim)
     for(const v of [-1,1])box(v*7,11,side*10,1.95,.47,1.97,trim)
    }
    // Cable trolley and reel housing on the two aisle faces.
    for(const side of [-1,1]){
     festoon(-26.4,34.77,side*1.42,5,1.94)
     for(let j=0;j<3;j++)box(2.67+2.9*j,33.71,side*4.536,2.28,.09,.12,ink)
     cabMotor(6.51,36.02,side*2.83,side)
     // Cross-beam gussets and painted witness marks on the rail trucks.
     for(const k of [-1,1]){
      box(side*7,2.76,k*10,1.84,.58,1.84,0x8d4124)
      box(side*7,3.17,k*10,1.89,.21,1.89,safety)
      strut(side*7,4.04,k*10,side*4.98,6.35,k*10,.394,0x425e69)
      box(side*7,27.92,k*10,1.85,.594,1.85,0x345765)
     }
    }
    cage(7,9,3,22)
    box(-14,34.13,0,4.92,1.26,3.71,gray)
    box(-14,25.1,0,5.12,.66,2.48,safety)
    drum(-14,33.88,0,.89,3.67)
    pennant(8.35,36,2.67)
   }else if(l.theme===4){
    for(const d of [-1,1]){
     strut(8,16,d*4,-8,.21,d*4,.33,rust)
     strut(8,.21,d*4,-8,16,d*4,.33,rust)
     strut(-8,16,d*4,8,16,d*4,.42,orange)
     marker(0,15.95,d*4.26,d,15,3.62)
     light(-7.46,15.6,d*4.03)
    }
    drum(8,17.6,0,1.05,3.65)
    pennant(-7.97,16.1,-4)
   }else if(l.theme===3){
    for(let k=-2;k<=2;k++){
     beam(-12,12,k*2-.42,-12,12,k*2+.42,1.05,gray)
     beam(-9.9,2.12,k*2,-10.01,2.91,k*2,.81,ink)
    }
    marker(0,2.6,-10.57,-1,id)
    pennant(4,4,-9)
   }
  }
  const district=world.children.find(o=>o.name==='Shipyard')
  const exclusion=[]
  let n=0,gantrySurface
  for(const o of district?.children||[]){
   if(!o.isMesh)continue
   const {x,y,z}=o.position
   if(['gantry','lamp','light','works'].includes(o.name)){
    exclusion.push([x,z,({gantry:14,lamp:1,light:4,works:16})[o.name]])
   }
   if(o.name==='gantry'&&q===2){
    sit(x,y,z,o.rotation.y,o.scale.x)
    if(!gantrySurface){
     gantrySurface=o.material.clone()
     gantrySurface.userData.library=false
     maskStructure(gantrySurface);coatSteel(gantrySurface,true)
    }
    o.material=gantrySurface
    const tag=8+(craneID++%7)
    // Hoist service platform, twin hoist motors and a diagonal access ladder.
    for(const side of [-1,1]){
     box(14,24.32,side*7.14,7.76,.84,.12,0x343e44)
     for(let k=0;k<4;k++)box(11+k*2.02,24.29,side*7.22,1.61,.63,.072,0xa35f27,true)
     box(14,23.1,side*7.5,9.54,.19,1.35,gray)
     for(const h of [23.78,24.24])box(14,h,side*8.09,9.54,.076,.076,safety)
     for(let k=0;k<=4;k++)box(9.38+2.3*k,23.69,side*8.08,.078,1.1,.078,safety)
     box(1,34.74,side*5.89,.36,.32,.37,0xff4826,true)
     marker(-28.18,22.07,side*6.67,side,15,3.5)
     marker(14,23.07,side*7.17,side,tag,4.71)
     light(-28.17,21.2,side*6.0)
     cage(9.06,7*side,1.2,19.8,-3,-side)
     for(const leg of [-1,1]){
      box(leg*8,2.04,side*7,2.63,.47,2.58,ink)
      box(leg*8,2.56,side*7,2.42,.48,2.35,safety)
      strut(leg*8,4.14,side*7,leg*5.3,18.6,-side*6,.33,0x6e3824)
     }
     for(const b of [-1,1])beam(9.06,1.2,7*side+b*.51,6.06,21,6*side+b*.51,.096,safety)
     for(let k=0;k<34;k++){
      const t=k/34
      box(9.06-3*t,1.2+19.8*t,(7-t)*side,.11,.1,1.16,trim)
     }
    }
    festoon(-11,21.48,6.38,5,2.54)
    pennant(17.56,25.27,-5.94)
    for(const k of [-1,1]){
     box(-16,21.26,3.08*k,3.7,.76,3.89,gray)
     box(-16,21.74,3.08*k,3.45,.32,3.69,ink)
     drum(-16,22.59,3.08*k,.73,2.78)
     for(const a of [-1,1])strut(-16+1.56*a,20.58,3.99*k,-16+1.06*a,8.25,4.13*k,.094,ink)
     box(-16,8.33,4.45*k,2.68,.41,1.01,orange)
     box(-16,8.54,4.45*k,2.56,.16,.82,wire)
    }
   }
   if(o.name!=='auction'&&o.name!=='works')continue
   for(const sign of [-1,1]){
    sit(x,y,z,o.rotation.y+(sign<0?Math.PI:0),o.scale.x)
    if(o.name==='auction'){
     gantrySign(-3.5*sign,6.02,10.78,n%4)
     box(4.5*sign,2.09,10.94,7.38,3.55,.14,0x62716c)
     for(const u of [1.24,7.75]){
      beam(u*sign,.37,11.09,u*sign,6.99,11.09,.155,gray)
      for(const h of [1.1,3.4,5.98])box(u*sign,h,11.09,.34,.12,.3,trim)
     }
     for(let j=0;j<3;j++){
      box(sign*(2.3+j*2.19),2,11.07,1.88,2.55,.26,j===1?0x2e4647:0x515951)
      for(let k=0;k<4;k++)box(sign*(2.3+j*2.19),2.88-k*.25,11.21,1.61,.09,.09,ink)
     }
     for(const j of [2,3.7,5.4,7.1]){
      box(j*sign,4.78,11.008,1.31,1.63,.025,0x895125,true)
      box(j*sign,4.78,11.04,.073,1.65,.05,gray)
      box(j*sign,4.95,11.04,1.31,.074,.05,gray)
     }
     box(7.93*sign,6.12,0,.12,.33,21.45,ink)
     for(let i=-9;i<10;i+=3)box(-7.9*sign,6.62,i,.19,.085,2.28,0xffd79a,true)
    }else{
     // Service bay lighting and folded roof machinery.
     gantrySign(0,7.28,8.29,4+n%4)
     for(const side of [-1,1]){
      box(side*11.77,4.07,8.32,.2,8.11,.19,gray)
      box(side*10.76,2.34,8.38,.31,4.69,.19,safety)
     }
     for(const u of [-9,-3,3,9])box(u,6.26,9.15,3.78,.077,.15,0xffdd9f,true)
    }
   }
   n++
  }
  // Utility feed and maintenance access run along the outside of each
  // rectangular warehouse. Keep all added equipment inside the original lot.
  let lotID=0
  for(const f of l.facilities){
   if(!['warehouse','factory','tanks'].includes(f.type))continue
   const i=lotID++
   if(f.type!=='warehouse'||l.district===3&&i%2===0||l.district===5&&i%4===0||l.district===6&&i%3===0)continue
   const w=f.w*.455,d=f.d*.455
   for(const side of [-1,1]){
    sit(f.x,3.04,f.y,-f.h+(side<0?Math.PI:0))
    const z=d+.78
    for(const a of [-1,1]){
     const u=a*(w-1.35)
     beam(u,0,z,u,8.05,z,.26,ink)
     beam(u,7.92,z,u,7.92,z+1.44,.2,gray)
     beam(u,6.86,z,u,7.9,z+1.14,.11,gray)
     box(u,7.88,z+1.48,1.36,.43,.87,ink)
     box(u,7.66,z+1.52,1.17,.12,.91,0xffce88,true)
     for(let k=0;k<4;k++)box(u,k*.47+.24,z,.29,.42,.29,k%2?ink:safety)
    }
    // Pairs of industrial cooling units with louvered fabrications.
    const u=-w+5.51
    box(u,.21,z+.16,6.15,.43,2.37,0x616055)
    for(let k=-1;k<=1;k++){
     const X=u+k*1.94
     box(X,1.71,z,1.88,2.61,1.8,k?0x929484:0x72796f)
     box(X,1.88,z+.93,1.52,1.63,.11,ink)
     for(let j=0;j<5;j++)box(X,1.28+j*.285,z+1.01,1.52,.099,.18,gray)
     box(X,3.08,z,1.94,.16,1.91,trim)
    }
    for(const s of [-1,1]){
     beam(u+s*3.26,.09,z,u+s*3.26,5.62,z,.135,rust)
     beam(u+s*3.26,5.62,z,u+s*3.26,5.62,z-2.84,.135,rust)
    }
    // A narrow lit marquee on top of the loading bay frame, not on the GLB.
    for(const X of [w-10.8,w-4.21])beam(X,0,z,X,6.03,z,.144,gray)
    gantrySign(w-7.5,5.34,z+.18,4+i%4)
    if(q===2){
     for(let k=0;k<3;k++)box(w-10.15+k*2.66,.36,z+.27,.3,.71,.3,safety)
     for(let k=0;k<4;k++){
      const X=w-9.05+k*1.11
      box(X,.37,z,.91,.75,1.23,k%2?0x86785a:0x465655)
      box(X,.77,z,.94,.11,1.28,0xb28c50)
     }
    }
   }
  }
  // Work lights, rooftop ventilators, rain gutters and loading-bay glazing.
  if(q===2&&(l.theme===2||l.theme===0)){
   const h=l.theme===2?17:6
   for(const [x,z] of harbor?.userData.yards||[]){
    for(const offset of [-29,0,29]){
     for(const sign of [-1,1]){
      sit(x+offset,2.9,z,sign<0?Math.PI:0)
      box(0,h-.03,12.18,25.62,.27,.35,gray)
      for(const k of [-1,1]){
       box(k*12.31,h*.5,11.95,.36,h,.36,gray)
       box(k*12.31,1.18,11.95,.43,2.36,.43,ink)
       box(k*12.31,1.82,11.95,.45,.44,.45,safety)
      }
      for(const k of [-8,0,8]){
       const v=h*.65
       box(k,v,11.76,5.7,.82,.13,ink)
       for(const t of [-2,-1,0,1,2])box(k+t*1.11,v,11.85,.95,.59,.073,(k+offset+t)%3?0x8b5d39:0x605440,true)
       box(k,h*.84,12.01,6.53,.25,1.57,0x45505b)
       box(k,h*.84-.158,12.51,3.2,.089,.26,0xffd5a5,true)
       for(const s of [-1,1])box(k+3.18*s,h*.41,11.75,.21,h*.82,.27,0x6a6d69)
      }
     }
     for(let i=-1;i<=1;i++){
      box(i*7,h+2.35,0,3.11,.81,1.95,gray)
      box(i*7,h+2.84,0,3.54,.19,2.28,trim)
     }
    }
   }
  }
  // Shelter belts and planted islands. Check the entire bounding disc, not
  // just the centre, including concave land boundaries and service routes.
  const aprons=(harbor?.userData.yards||[]).map(([x,z])=>[x,z+4,48,24])
  for(const f of l.facilities){
   const sn=Math.abs(Math.sin(f.h)),cs=Math.abs(Math.cos(f.h))
   aprons.push([f.x,f.y,(cs*f.w+sn*f.d)*.5+3,(cs*f.d+sn*f.w)*.5+3])
  }
  const border=l.bounds
  const segments=l.shorelines.map(([x,z,u,v])=>{
   const dx=u-x,dz=v-z,d=Math.hypot(dx,dz)
   return [x,z,dx/(d||1),dz/(d||1),d]
  })
  function free(x,z,w){
   if(x<border.minX+w||x>border.maxX-w||z<border.minY+w||z>border.maxY-w)return false
   if(aprons.some(([a,b,m,n])=>Math.abs(x-a)<m+w&&Math.abs(z-b)<n+w))return false
   if(exclusion.some(([a,b,d])=>(x-a)**2+(z-b)**2<(w+d)**2))return false
   const clearance=(w+5.1)**2
   for(const [a,b,u,v,d] of segments){
    const dx=x-a,dz=z-b,k=Math.min(d,Math.max(0,dx*u+dz*v))
    if((dx-k*u)**2+(dz-k*v)**2<clearance)return false
   }
   return HarborGeometry.containsLand(l,x,z)
  }
  const leaf=[0x485d43,0x626b41,0x798344,0x526c51,0x838156,0x617450,0x36534a]
  function tree(x,z,h,far=false){
   const angle=r()*turn,w=h*(.7+.22*r()),tag=r()<.5?0:1
   const color=leaf[Math.floor(r()*leaf.length)]
   for(let k=0;k<(far?2:3);k++){
    item.position.set(x,2.82+h*.472,z)
    item.rotation.set(0,angle+k*Math.PI/(far?2:3),0);item.scale.set(w,h,1)
    put(plants,[tag,color])
   }
   if(!far){
    pool(x,z,w*1.15)
    if(h>4)beam(x,2.84,z,x,2.84+h*.36,z,h*.026,0x46372b)
   }
  }
  const focus=l.spawn||{x:0,y:0}
  if(q===2){
   // The rubber guards are within the same half-metre offset used by
   // existing dock fenders. Keep the fixed ladder bays and fairleads free.
   const racks=[],rng=seeded(1768+(l.stageNo||1))
   for(const [x,z,tx,tz,len] of segments){
    if(len<16)continue
    const mx=x+tx*len*.5,mz=z+tz*len*.5
    if(mx<=border.minX+.1||mx>=border.maxX-.1||mz<=border.minY+.1||mz>=border.maxY-.1)continue
    const dir=HarborGeometry.containsLand(l,mx-tz*1.72,mz+tx*1.72)?1:-1
    for(let off=8.89;off<len-3.67;off+=17.1+(rng()<.4?2.9:12.9)){
     const t=8.89+10*Math.round((off-8.89)*.1)
     if(t>len-3.14)continue
     const px=x+tx*t,pz=z+tz*t
     if(!HarborGeometry.containsLand(l,px-tz*dir*2,pz+tx*dir*2))continue
     const score=Math.hypot(px-focus.x,pz-focus.y)+rng()*85
     racks.push([score,px,pz,-Math.atan2(tz,tx),dir])
    }
   }
   racks.sort((a,b)=>a[0]-b[0])
   let k=0
   for(const [,x,z,a,dir] of racks.slice(0,40)){
    sit(x,0,z,a)
    const h=1.43+.13*rng(),size=1.04+rng()*.19
    item.position.set(0,h,-dir*.245);item.rotation.set(0,0,rng()*turn)
    item.scale.set(size,size,1.16);put(tires,k%3===2?0x323435:rubber)
    for(const side of [-1,1]){
     strut(.61*side,2.94,-.09*dir,.37*side,h+.44,-.366*dir,.068,0x654230)
     box(.61*side,2.974,.079*dir,.22,.18,.49,gray)
    }
    if(k%4===1){
     // Painted water gauge below the coping, readable at close range.
     const u=-1.16
     box(u,1.54,-dir*.059,.28,2.61,.096,trim)
     for(let i=0;i<6;i++)box(u,2.66-i*.43,-dir*.135,.29,.215,.047,i<2?rust:ink)
    }else if(k%3===2){
     // A pair of hawsers sits outside the 2.76 m pedestrian corridor.
     for(const r of [.49,.69]){
      item.position.set(.27,2.96,1.49*dir)
      item.rotation.set(-Math.PI/2,0,.33);item.scale.set(r*1.58,r,.46)
      put(tires,0xab8051)
     }
    }
    k++
   }
   sit(0,0,0)
  }
  const candidates=[]
  for(const [x,z,tx,tz,d] of segments){
   if(d<17)continue
   const a=x+tx*d*.5,b=z+tz*d*.5
   if(a<=border.minX+.1||a>=border.maxX-.1||b<=border.minY+.1||b>=border.maxY-.1)continue
   const sign=HarborGeometry.containsLand(l,a-tz,b+tx)?1:-1
   for(let t=5+r()*7;t<d;t+=11+r()*8){
    const depth=r()<.46?13+r()*11:32+r()*29
    const u=x+t*tx-depth*tz*sign,v=z+t*tz+depth*tx*sign
    candidates.push([u,v,tx,tz,Math.hypot(u-focus.x,v-focus.y)])
   }
  }
  candidates.sort((a,b)=>a[4]-b[4])
  let garden=0
  sit(0,0,0)
  for(const [x,z,tx,tz] of candidates){
   if(garden>=q*9)break
   if(!free(x,z,7.6))continue
   exclusion.push([x,z,8.25]);garden++
   const h=7+r()*6
   tree(x,z,h)
   tree(x-3.78*tx,z-3.78*tz,h*(.56+.365*r()))
   for(let i=0;i<(q===2?6:2);i++){
    const t=r()*10-5,b=r()*2.8-1.4
    tree(x+t*tx-b*tz,z+t*tz+b*tx,1.81+r()*1.7)
   }
   // Low stone edging supporting the planting bed.
   sit(x,2.86,z,-Math.atan2(tz,tx))
   box(0,.095,0,12.25,.19,4.25,0x39352a)
   for(const side of [-1,1]){
    box(6.12*side,.18,0,.16,.36,4.5,gray)
    box(0,.18,2.16*side,12.21,.36,.16,gray)
   }
   sit(0,0,0)
  }
  // Keep shelters and cable reels in the smaller parcels between sheds
  // and landscaped beds. They sit back from the pedestrian lane.
  if(q===2){
   let stations=0
   for(const [x,z,tx,tz] of candidates){
    if(stations>=12)break
    if(!free(x,z,4.78))continue
    exclusion.push([x,z,4.8]);stations++
    const onLeft=HarborGeometry.containsLand(l,x-tz*7,z+tx*7)
    sit(x,2.865,z,-Math.atan2(tz,tx)+(onLeft?Math.PI:0))
    box(0,.012,0,7.8,.05,4.8,0x565952)
    for(const a of [-1,1])box(3.58*a,.049,0,.14,.025,4.23,0xcdab63)
    if(stations%3===1){
     // Dispatcher cabin, window frames, utilities and VHF aerial.
     box(-.61,.21,0,5.25,.39,3.56,gray)
     box(-.61,1.74,0,4.91,2.9,3.25,0xb19c72)
     box(-.61,2.16,0,5.03,1.16,3.35,0x243e48)
     for(const s of [-1,1]){
      for(let i=0;i<5;i++){
       box(-2.97+1.18*i,2.16,s*1.69,.095,1.25,.097,trim)
       if(i!==4)box(-2.38+i*1.18,2.18,s*1.687,1.02,.97,.021,i===0?0xaf7344:0x5f503f,true)
      }
      for(const z of [-1.58,0,1.58])box(-.61+s*2.54,2.17,z,.09,1.23,.1,trim)
      box(-.61,1.48,s*1.68,5.2,.16,.16,ink)
     }
     box(-.61,3.31,0,5.9,.32,4.37,0x385260)
     box(-.61,3.11,1.91,3.41,.096,.28,0xffce94,true)
     beam(-2,3.42,0,-2,7.81,0,.097,gray)
     for(let y=5.2;y<7.8;y+=1.36)beam(-2.77,y,0,-1.23,y,0,.063,trim)
     box(.51,3.78,-.2,1.67,.62,.93,ink)
     box(.51,4.14,-.2,1.89,.12,1.05,gray)
     box(2.59,.7,0,1.24,1.34,2.21,0x395758)
     box(2.59,1.41,0,1.38,.11,2.36,ink)
    }else{
     // Low pallets with strapping, plugs, contrasting reel flanges.
     for(let k=-1;k<=1;k++){
      const x=k*2.2
      cradle(x,.026,0)
      if((stations+k)%2){
       const h=1.02+r()*.83
       freight(x,.275,0,h,k===0?0x39717c:0x9b7546)
      }else{
       beam(x-.72,1.233,0,x+.72,1.233,0,1.42,ink)
       for(const d of [-1,1]){
        beam(x+d*.69,1.233,0,x+d*.84,1.233,0,1.91,k?safety:rust)
        beam(x+d*.84,1.233,0,x+d*.93,1.233,0,.47,ink)
       }
      }
     }
    }
   }
   sit(0,0,0)
  }
  // Secured deck cargo is placed behind the pedestrian corridor on
  // unoccupied hardstanding only, at the same clearance as service lots.
  if(q===2){
   let loads=0
   for(const [x,z,tx,tz] of candidates){
    if(loads===10)break
    if(!free(x,z,3.82))continue
    exclusion.push([x,z,3.91])
    sit(x,2.86,z,-Math.atan2(tz,tx))
    for(const k of [-1,0,1]){
     const px=k*2.08,pz=.39*r()-.17
     const finish=[0xb9834d,0x637462,0xb39862,0xa95132][(loads+1+k)%4]
     cradle(px,0,pz)
     freight(px,.246,pz,1.11,finish)
     if((k+loads)%3===1){
      cradle(px,1.359,pz)
      freight(px,1.608,pz,.94,0xa39069)
     }
    }
    loads++
   }
   sit(0,0,0)
  }
  // Outermost land strips are backed by a loose line of windbreak trees.
  for(const [x,z,a,b,d] of segments){
   if(d<32)continue
   const mx=x+d*a*.5,mz=z+d*b*.5
   const dx=mx===border.minX?-1:mx===border.maxX?1:0
   const dz=mz===border.minY?-1:mz===border.maxY?1:0
   if(!(dx||dz))continue
   for(let k=r()*21+7;k<d-7;k+=q===2?14:24){
    const along=k+r()*5,off=7+13*r(),h=9+r()*11
    const px=x+along*a+off*dx,pz=z+along*b+off*dz
    tree(px,pz,h,true)
    if(r()>.45)tree(px-a*5,pz-b*5,h*.59,true)
   }
  }
  function batch(array,g,m,cast=true,receive=true){
   if(!array.length){g.dispose();m.dispose();return}
   const o=new T.InstancedMesh(g,m,array.length),color=new T.Color()
   let i=0
   for(const [matrix,c] of array){
    o.setMatrixAt(i,matrix)
    if(c)o.setColorAt(i,color.setHex(c))
    i++
   }
   o.receiveShadow=receive;o.castShadow=cast&&q===2
   maskStructure(m);root.add(o)
   return o
  }
  function material(){return new T.MeshStandardMaterial({roughness:.63,metalness:.27,envMapIntensity:.24})}
  const painted=batch(steel,new T.BoxGeometry(),material())
  if(q===2)coatSteel(painted?.material,true,2)
  batch(poles,new T.CylinderGeometry(.5,.52,1,6),material())
  batch(lit,new T.BoxGeometry(),new T.MeshBasicMaterial({toneMapped:false}),false,false)
  if(q===2){
   // One instance buffer for all rubber fenders and hawsers, plus an
   // independent set of semicircular ladder guards and striped windsocks.
   batch(tires,new T.TorusGeometry(.52,.165,5,14),new T.MeshStandardMaterial({roughness:.72,metalness:.08}),false)
   batch(hoops,new T.TorusGeometry(.55,.033,3,7,Math.PI),material(),false)
   if(flags.length){
    // Animate short tapered segments downwind from the existing local
    // weather state. Slack windsocks droop, and the clock stops on pause.
    const stride=5,cloth=new T.CylinderGeometry(.45,.5,1,8,1,true)
    const sleeve=new T.InstancedMesh(cloth,new T.MeshLambertMaterial({side:T.DoubleSide}),stride*flags.length)
    sleeve.instanceMatrix.setUsage(T.DynamicDrawUsage)
    sleeve.frustumCulled=false;maskStructure(sleeve.material);root.add(sleeve)
    const red=new T.Color(0xf25125),white=new T.Color(0xffedd1)
    for(let i=0;i<sleeve.count;i++)sleeve.setColorAt(i,(i%stride)%2?white:red)
    const start=new T.Vector3(),axis=new T.Vector3()
    let prev=-1
    animateWind=()=>{
     const t=home.open?waterU.waterLook.value.w:s.time
     if(Math.abs(prev-t)<.045)return
     prev=t
     const az=weather.direction*Math.PI/180,flow=1-Math.exp(-Math.abs(weather.speed)*.148)
     let i=0
     for(const p of flags){
      start.copy(p)
      for(let j=0;j<stride;j++){
       const wave=Math.sin(t*4.3+p.x+j*.73)
       const yaw=az+.085*wave
       const angle=Math.min(1.47,.14+1.26*flow+wave*.11*flow-j*.026)
       const flat=Math.sin(angle)
       axis.set(-Math.sin(yaw)*flat,-Math.cos(angle),Math.cos(yaw)*flat)
       item.position.copy(start).addScaledVector(axis,.325)
       item.quaternion.setFromUnitVectors(up,axis)
       const w=.83-.101*j
       item.scale.set(w,.694,w);item.updateMatrix()
       sleeve.setMatrixAt(i++,item.matrix)
       start.addScaledVector(axis,.65)
      }
     }
     sleeve.instanceMatrix.needsUpdate=true
    }
   }
  }
  if(pools.length){
   const m=new T.MeshBasicMaterial({transparent:true,depthWrite:false,color:0x100d0b,opacity:.43})
   batch(pools,new T.PlaneGeometry(),m,false,false)
   const prior=m.onBeforeCompile
   m.customProgramCacheKey=()=>'bed-shadow'
   m.onBeforeCompile=(sh,r)=>{
    prior(sh,r)
    sh.vertexShader='varying vec2 bedUv;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n bedUv=uv*2.-1.;')
    sh.fragmentShader='varying vec2 bedUv;\n'+sh.fragmentShader.replace('#include <opaque_fragment>','diffuseColor.a*=pow(max(.0,1.-dot(bedUv,bedUv)),2.);\n#include <opaque_fragment>')
   }
  }
  function quads(list,material,leafy){
   const xyz=[],rgb=[],uv=[],norm=[],indices=[],p=new T.Vector3(),n=new T.Vector3(),c=new T.Color()
   for(const [matrix,id] of list){
    const base=xyz.length/3
    if(leafy)c.setHex(id[1])
    for(const [a,b] of [[0,0],[1,0],[1,1],[0,1]]){
     p.set(a-.5,b-.5,0).applyMatrix4(matrix)
     n.set(leafy?(a-.5)*.59:0,leafy?b*.53:0,1).transformDirection(matrix)
     xyz.push(p.x,p.y,p.z);norm.push(n.x,n.y,n.z)
     if(leafy){
      uv.push((id[0]+.005+a*.99)*.5,.003+b*.994)
      const k=.42+.85*b
      rgb.push(c.r*k,c.g*k,c.b*k)
     }else uv.push(.01+.98*a,1-(id+.04+.92*(1-b))/16)
    }
    indices.push(base,base+1,base+2,base,base+2,base+3)
   }
   const geom=new T.BufferGeometry()
   geom.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
   geom.setAttribute('normal',new T.Float32BufferAttribute(norm,3))
   geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   if(leafy)geom.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
   geom.setIndex(indices)
   const mesh=new T.Mesh(geom,material)
   mesh.castShadow=leafy&&q===2;mesh.receiveShadow=true;root.add(mesh)
   maskStructure(material)
  }
  if(plates.length){
   labels??=placards()
   const tex=new T.CanvasTexture(labels);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
   const m=new T.MeshStandardMaterial({map:tex,roughness:.53,metalness:.18,emissive:0xffcf89,emissiveMap:tex,emissiveIntensity:.32})
   quads(plates,m,false)
  }
  if(plants.length){
   canvas??=foliage()
   const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace
   const m=new T.MeshLambertMaterial({map:tex,alphaTest:.35,side:T.DoubleSide,vertexColors:true})
   m.shadowSide=T.DoubleSide
   quads(plants,m,true)
   const prior=m.onBeforeCompile
   m.customProgramCacheKey=()=>'tree-crown'
   m.onBeforeCompile=(sh,r)=>{
    prior(sh,r);sh.uniforms.yardSun=waterU.sunDir
    sh.fragmentShader='uniform vec3 yardSun;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
     vec3 eyeRay=inverseTransformDirection(-normalize(vViewPosition),viewMatrix);
     float transmission=pow(max(0.,dot(eyeRay,yardSun)),4.);
     float day=smoothstep(.02,.115,yardSun.y);
     outgoingLight+=diffuseColor.rgb*vec3(1.55,.93,.38)*(.058+day*(.21+transmission*1.05));
     #include <opaque_fragment>`)
   }
  }
 }
 function update(l){
  if(!window.Seaport?.stats.kit)return
  if(root?.parent!==world||old!==l||lastTier!==tier){
   if(root?.parent===world){world.remove(root);disposeTree(root)}
   animateWind=null
   root=new T.Group();root.name='Quayside services';world.add(root)
   tier=lastTier;old=l;harbor=null;batches=-1
   if(tier>0&&l.harbor&&l.bounds&&l.facilities?.length&&l.shorelines?.length){
    harbor=world.children.find(o=>o.userData.yards)
    furnish(l,tier)
   }
  }
  finishHarbor()
  animateWind?.()
 }
 return {update}
})()


;// The three small GLBs are a single mesh each. Their service gear is built
// once, before upload, in the asset's native metres. Clones then share the
// indexed buffers, shadow flags, material and disposal path of the source.
window.Inshore=(()=>{
 const T=THREE
 const profiles={
  fishing_boat_small:{length:13,house:[-3.07,1.25,3.31,4.66],kind:0},
  workboat_port:{length:32,house:[2.68,10.83,6.36,7.44],kind:1},
  patrol_boat:{length:26,house:[-6.04,5.86,6.35,9.14],kind:2}
 }
 const ink=0x1b2a2f,iron=0x405155,cream=0xf3eacb,chrome=0xbcc6bd
 const rubber=0x1c2223,hemp=0xa47543,red=0xd3451c,brass=0xc79145
 const lamp=0xffc17b,green=0x3dff9c,port=0xff2612
 const tau=Math.PI*2
 function appendGear(g,fromMesh,kind){
  const pos=[],norm=[],index=[],aux=[],coords=[]
  const inv=fromMesh.clone().invert(),normalMatrix=new T.Matrix3().getNormalMatrix(inv)
  const v=new T.Vector3(),color=new T.Color(),axis=new T.Vector3(0,1,0),q=new T.Quaternion()
  const cube=new T.BoxGeometry(1,1,1)
  const rounded=new T.SphereGeometry(1,9,6)
  const pipe=new T.CylinderGeometry(1,1,1,7)
  const wire=new T.CylinderGeometry(1,1,1,5,1,true)
  const wheel=new T.TorusGeometry(1,.285,6,15)
  const hoop=new T.TorusGeometry(1,.142,5,16)
  const count=g.attributes.position.count
  function add(shape,x,y,z,w,h,d,tint,mode=1,turn){
   const a=shape.attributes,start=count+pos.length/3
   color.setHex(tint)
   for(let k=0;k<a.position.count;k++){
    v.fromBufferAttribute(a.position,k)
    v.set(v.x*w,v.y*h,v.z*d)
    if(turn)v.applyQuaternion(turn)
    v.set(v.x+x,v.y+y,v.z+z).applyMatrix4(inv)
    pos.push(v.x,v.y,v.z)
    v.fromBufferAttribute(a.normal,k)
    v.set(v.x/w,v.y/h,v.z/d)
    if(turn)v.applyQuaternion(turn)
    v.applyNormalMatrix(normalMatrix)
    norm.push(v.x,v.y,v.z)
    coords.push(a.uv.getX(k),a.uv.getY(k))
    aux.push(color.r,color.g,color.b,mode)
   }
   for(const i of shape.index.array)index.push(start+i)
  }
  const box=(x,y,z,w,h,d,c,mode=1)=>add(cube,x,y,z,w,h,d,c,mode)
  const bulb=(x,y,z,w,h,d,c,mode=1)=>add(rounded,x,y,z,w,h,d,c,mode)
  const cyl=(x,y,z,r,h,c,mode=1)=>add(pipe,x,y,z,r,h,r,c,mode)
  const ring=(x,y,z,r,c,mode=1,yaw=0)=>add(mode===2?wheel:hoop,x,y,z,r,r,r,c,mode,q.setFromAxisAngle(axis,yaw))
  function rod(a,b,r,col,mode=1){
   const dir=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]),len=dir.length()
   if(len<.001)return
   q.setFromUnitVectors(axis,dir.normalize())
   add(r<.065?wire:pipe,(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,r,len,r,col,mode,q)
  }
  function chain(points,r,c){
   for(let j=1;j<points.length;j++)rod(points[j-1],points[j],r,c)
  }
  function beacon(x,y,z,k,c){
   cyl(x,y-.116*k,z,.117*k,.13*k,ink)
   cyl(x,y,z,.091*k,.161*k,c,4)
   cyl(x,y+.092*k,z,.11*k,.043*k,iron)
  }
  function tire(x,y,z,r,top,side,yaw=0){
   const tip=side*(z-r*.76)
   ring(x,y,side*z,r,rubber,2,side*yaw)
   for(const u of [-1,1])rod([x+u*r*.72,top-.012,tip],[x+u*r*.35,y+r*.81,side*z],r*.078,hemp)
  }
  function lifering(x,y,z,r){
   ring(x,y,z,r,red,6)
   for(const u of [-1,1])box(x+u*r*.76,y,z,r*.41,r*.19,r*.68,chrome)
  }
  function locker(x,y,z,w,h,d,c){
   box(x,y+h*.5,z,w,h,d,c)
   box(x,y+h,z,w*1.045,h*.14,d*1.05,cream)
   for(const side of [-1,1]){
    box(x+w*.51*side,y+h*.73,z,w*.058,h*.105,d*.34,ink)
    box(x+w*.32*side,y+h*.58,z,w*.13,h*1.04,d*1.082,ink)
   }
  }
  function rail(points,h,r){
   const top=points.map(([x,y,z])=>[x,y+h,z]),middle=points.map(([x,y,z])=>[x,y+h*.48,z])
   for(let j=0;j<points.length;j++)rod(points[j],top[j],r,iron)
   chain(top,r*1.13,chrome);chain(middle,r*.58,chrome)
  }
  if(kind===0){
   // Seine boat. The bow of this asset is at negative x, unlike the launch.
   for(const s of [-1,1]){
    // Tires hang from paired bridles over the rubbing strake.
    tire(-2.91,1.31,2.55,.337,2.03,s,-.23)
    tire(.17,1.03,2.756,.307,1.84,s)
    tire(3.34,1.08,2.417,.354,1.86,s,.215)
    rail([[-5.54,2.43,1.03*s],[-4.55,2.23,1.69*s],[-3.5,2.1,2.08*s],[-2.6,2.025,2.33*s]],.493,.026)
    rail([[2.77,1.70,2.26*s],[3.64,1.73,2.12*s],[4.66,1.78,1.85*s],[5.26,1.785,1.53*s]],.59,.029)
    // Cabinet trim, door latch, running lights and sun visor.
    box(-.93,4.79,1.495*s,4.13,.13,.169,iron)
    box(-.93,4.82,1.567*s,3.97,.034,.043,brass)
    rod([-.52,2.02,1.576*s],[-.52,3.27,1.576*s],.028,chrome)
    box(-1.29,2.89,1.551*s,.21,.062,.079,brass)
    box(-2.28,4.996,1.285*s,.456,.175,.319,iron)
    beacon(-2.28,5.197,1.285*s,.946,s===1?port:green)
    box(-2.37,4.649,1.526*s,.36,.108,.115,lamp,4)
    box(.716,4.649,1.529*s,.32,.108,.115,lamp,4)
    box(1.973,2.939,1.68*s,1.15,.55,.323,iron)
    lifering(1.99,2.99,1.929*s,.362)
    // Floodlit rack on the stern bulkhead with an enclosed engine vent.
    box(3.255,2.767,1.074*s,.22,1.238,.651,cream)
    box(3.384,2.767,1.074*s,.06,1.096,.558,ink)
    for(let i=-3;i<=3;i++)box(3.423,2.764+i*.138,1.074*s,.072,.054,.545,chrome)
    box(3.274,3.519,.978*s,.231,.205,.607,iron)
    box(3.403,3.519,.978*s,.053,.122,.438,lamp,4)
    // Aft boom stays, lashed to the textured rails.
    rod([2.507,8.615,0],[4.66,2.37,1.85*s],.017,iron)
    rod([2.507,8.615,0],[-2.88,4.98,1.26*s],.016,iron)
    cyl(-2.88,4.965,1.26*s,.063,.146,chrome)
    rod([-.94,4.85,.9*s],[-1.06,7.51,1.025*s],.027,iron)
    box(-3.11,4.676,.982*s,.191,.176,.436,iron)
    box(-3.221,4.664,.982*s,.041,.111,.364,lamp,4)
    // Bronze shackles on the hoist.
    rod([-4.085,2.727,.8*s],[-4.085,2.727,1.041*s],.105,brass)
   }
   // The aft wheelhouse wall was completely bare. Fit two framed lights
   // facing the working deck and a short rain deflector over the seals.
   for(const s of [-1,1]){
    box(1.242,4.254,s*.737,.114,.702,1.125,iron)
    box(1.31,4.256,s*.737,.04,.578,1.002,0x234453,3)
    box(1.341,4.234,s*.928,.042,.61,.047,chrome)
    rod([1.378,4.504,s*.727],[1.378,3.98,s*.545],.016,rubber,2)
    rod([-1.842,3.29,s*1.541],[-2.802,3.29,s*1.541],.028,chrome)
    // Stern block, paired stays and the running end made fast at the rail.
    rod([6.04,7.161,s*.124],[6.203,6.765,s*.124],.036,iron)
    rod([6.203,6.765,s*.124],[6.121,6.522,s*.124],.027,iron)
    rod([6.17,6.67,s*.097],[5.593,2.027,s*.876],.018,hemp)
    cyl(5.593,1.959,s*.876,.085,.225,ink)
    cyl(5.593,2.078,s*.876,.117,.05,brass)
   }
   box(1.306,4.695,0,.258,.097,2.97,cream)
   rod([6.172,6.682,-.141],[6.172,6.682,.141],.123,brass)
   // Open trawl net on the stern, buoy line, crates on alternate sides.
   box(4.134,1.774,.866,1.42,.275,1.313,iron)
   bulb(4.074,2.034,.91,.72,.355,.644,0x337b68,5)
   bulb(4.258,2.285,.93,.605,.262,.537,0x4e9076,5)
   for(let i=0;i<8;i++){
    const t=i*.79
    bulb(4.19+.553*Math.cos(t),2.275+.097*Math.cos(t*2),.91+.519*Math.sin(t),.126,.144,.126,i%3?0xdc5524:cream)
   }
   locker(3.99,1.678,-.91,1.032,.608,.923,0x286879)
   locker(3.99,2.319,-.91,.952,.378,.851,0xc26f25)
   // Rollers, rescue line, chain guard and working lights.
   box(-2.954,4.76,0,.255,.137,3.022,iron)
   box(3.28,2.732,0,.18,1.964,1.32,iron)
   box(3.398,2.687,0,.075,1.811,1.144,0x977459)
   box(3.454,3.082,0,.049,.611,.729,0x243b3e,3)
   box(3.47,2.597,-.381,.048,.055,.159,brass)
   rod([2.568,8.491,-1.02],[2.568,8.491,1.02],.041,iron)
   for(const s of [-1,1]){
    rod([2.559,7.982,0],[2.568,8.49,s],.028,chrome)
    beacon(2.568,8.644,.945*s,.878,lamp)
   }
   beacon(2.567,9.616,.014,.87,port)
   // Two tie-down bands keep the roof raft on its cradle.
   for(const s of [-1,1])box(.703,5.217,.585*s,.905,.641,.085,iron)
   box(-1.56,6.351,0,.65,.101,1.986,cream)
   box(-1.56,6.396,0,.47,.038,1.602,iron)
  }else if(kind===1){
   // Anchor-handling winch, grooved wire pack, paired stern pins and
   // roller. Locate the drums on the centreline, clear of both cranes.
   const ochre=0xe4a337,navy=0x214755
   box(-5.6,.756,0,2.485,.321,3.264,navy)
   rod([-5.6,1.671,-1.64],[-5.6,1.671,1.64],.286,iron)
   rod([-5.6,1.671,-1.017],[-5.6,1.671,1.017],.664,iron)
   for(let j=-9;j<=9;j++){
    const u=j*.104
    rod([-5.6,1.671,u-.037],[-5.6,1.671,u+.037],.69,j%3===0?0x727677:0x85837a)
   }
   rod([-15.509,1.322,-1.275],[-15.509,1.322,1.275],.284,chrome)
   for(const s of [-1,1]){
    rod([-5.6,1.671,.988*s],[-5.6,1.671,1.082*s],.814,ochre)
    box(-5.6,1.273,1.272*s,1.343,1.147,.274,navy)
    rod([-5.6,1.671,1.324*s],[-5.6,1.671,1.66*s],.29,chrome)
    rod([-5.6,1.671,1.667*s],[-5.6,1.671,1.749*s],.187,ochre)
    box(-15.343,1.197,1.411*s,.706,.94,.251,navy)
    box(-14.413,.769,.769*s,.812,.37,.866,iron)
    cyl(-14.413,1.436,.769*s,.246,1.134,chrome)
    cyl(-14.413,1.941,.769*s,.284,.137,ochre)
    box(-14.413,2.072,.679*s,.476,.137,.696,ink)
    // Steel channels back the rubber fenders. Rubbers remain proud of them.
    box(-6.606,.875,4.891*s,16.771,.286,.203,ink,2)
    box(-6.606,1.433,4.624*s,16.587,.129,.193,navy)
    for(const x of [-14.186,-11.366,-8.179,-5.428,-1.611]){
     box(x,1.069,4.868*s,.223,.778,.247,rubber,2)
     box(x,1.477,4.72*s,.246,.078,.234,ochre)
    }
   }
   // Double crane tender, stern service lockers and cargo cradles.
   for(const s of [-1,1]){
    for(const x of [-12.76,-9.28,-3.52,.21])tire(x,.709,5.085,.513,1.604,s)
    tire(5.499,1.73,5.01,.699,2.756,s,.03)
    tire(9.632,2.28,4.526,.639,3.46,s,.24)
    rail([[-14.84,1.43,s*4.42],[-12.13,1.452,s*4.51],[-9.35,1.474,s*4.532]],1.107,.063)
    rail([[-4.58,1.512,s*4.525],[-2.44,1.512,s*4.521],[.015,1.63,s*4.527],[1.645,1.67,s*4.47]],1.079,.056)
    // Corner stays and wire sheaves above the two original loading booms.
    const cz=s*3.599
    rod([-7.18,6.177,cz],[-6.45,7.984,cz],.076,iron)
    rod([-6.45,7.984,cz],[1.87,6.413,cz],.032,ink)
    rod([-6.45,7.984,cz],[-5.89,6.219,cz],.049,iron)
    rod([-6.45,7.984,cz-.114],[-6.45,7.984,cz+.114],.192,brass)
    // Jib trunnion, exposed piston, hose loops and a reeved hook block.
    // The base model has a bare knuckle, a ram and only one fall on each jib.
    rod([-6.756,5.586,cz-.949],[-6.756,5.586,cz+.949],.317,ink)
    for(const b of [-1,1]){
     rod([-6.756,5.586,cz+.927*b],[-6.756,5.586,cz+1.016*b],.201,chrome)
     const u=cz+b*.432
     rod([-5.916,3.987,u],[-4.084,4.759,u],.144,0xb57121)
     rod([-4.084,4.759,u],[-2.051,5.672,u],.088,chrome)
     rod([-2.051,5.672,u],[-2.051,6.041,u],.131,ink)
     chain([[-6.431,4.075,u],[-6.03,3.664,u],[-5.73,3.753,u],[-5.736,4.04,u]],.046,ink)
     chain([[-6.365,6.388,u],[-4.10,6.63,u],[-1.51,6.62,u*.94],[1.696,6.473,cz+.136*b]],.039,ink)
     box(1.732,6.308,cz+.262*b,.524,.509,.115,ochre)
     rod([1.857,6.304,cz+.122*b],[1.857,4.699,cz+.122*b],.029,ink)
    }
    rod([1.792,6.271,cz-.354],[1.792,6.271,cz+.354],.126,chrome)
    box(1.86,4.602,cz,.247,.42,.397,ink)
    box(1.86,4.603,cz,.269,.104,.425,ochre)
    // Ladder and stand-offs follow the outer kingpost.
    for(const x of [-6.907,-6.37])rod([x,1.147,cz-s*1.392],[x,5.073,cz-s*1.392],.047,iron)
    for(let i=0;i<11;i++)rod([-6.907,1.634+.312*i,cz-s*1.392],[-6.37,1.634+.312*i,cz-s*1.392],.033,chrome)
    for(let i=0;i<3;i++)rod([-6.658,1.727+1.48*i,cz],[-6.658,1.727+1.48*i,cz-s*1.43],.084,ink)
    box(-7.617,5.737,cz,1.09,.385,1.94,ink)
    for(let i=0;i<3;i++)box(-7.617,5.737,cz+(i-1)*.541,.902,.421,.249,brass)
    locker(-12.60,.543,2.746*s,2.318,1.45,1.842,0x305764)
    locker(-1.022,.557,1.644*s,2.34,1.293,1.823,0x825c3b)
    // Navigation bridge and brow, articulated bulkhead vents.
    box(7.38,6.92,3.618*s,7.363,1.215,.603,ink)
    for(let j=0;j<5;j++)box(4.477+j*1.45,6.903,3.951*s,1.262,.93,.086,0x27485a,3)
    box(7.361,7.55,3.907*s,7.42,.144,.481,cream)
    for(const x of [5.08,9.01]){
     box(x,4.976,3.638*s,1.782,1.42,.495,iron)
     for(let j=-2;j<=2;j++)box(x,4.97+j*.25,3.91*s,1.619,.088,.214,cream)
    }
    box(3.723,7.813,3.529*s,1.204,.592,.659,ink)
    box(3.084,7.808,3.529*s,.146,.392,.474,lamp,4)
    beacon(5.26,8.243,3.557*s,1.984,s===1?green:port)
    // Recessed access door, ladder to the work deck, visor and wiper pivots.
    box(7.035,4.54,s*3.819,1.162,2.346,.099,navy)
    box(7.035,4.54,s*3.882,.973,2.232,.08,cream)
    box(7.035,5.001,s*3.934,.702,.649,.057,0x233745,3)
    box(7.273,4.3,s*3.979,.245,.099,.118,brass)
    for(const x of [6.303,7.824])rod([x,3.312,s*3.986],[x,5.858,s*3.986],.057,chrome)
    box(7.378,6.344,3.872*s,7.286,.118,.372,chrome)
    for(let j=0;j<5;j++){
     const x=4.477+j*1.45
     rod([x-.257,6.392,4.061*s],[x+.174,7.295,4.061*s],.032,ink)
     rod([x+.174,7.295,4.061*s],[x+.174,6.623,4.061*s],.034,ink)
    }
    rail([[3.372,3.261,s*4.455],[5.472,3.318,s*4.443],[7.493,3.365,s*4.403],[9.77,3.409,s*4.154],[11.624,3.411,s*3.574]],.978,.041)
    lifering(5.922,3.858,s*4.547,.389)
    // Follow the moulded forecastle sheer with a half-round capping strip.
    const fwd=[[10.25,3.817,4.197],[11.37,3.906,3.9],[12.55,3.969,3.531],[13.945,3.982,2.858],[14.921,3.977,1.972],[15.55,3.98,1.02],[15.707,3.98,0]]
    chain(fwd.map(([x,y,u])=>[x,y,u*s]),.077,navy)
    const yaw=s*.458
    add(rounded,13.029,3.575,3.423*s,.423,.169,.084,ink,1,q.setFromAxisAngle(axis,yaw))
    add(hoop,13.065,3.575,3.486*s,.409,.186,.234,chrome,1,q.setFromAxisAngle(axis,yaw))
    // Pilot ladder handholds.
    for(const x of [2.417,2.997])rod([x,2.727,s*4.482],[x,3.421,s*4.482],.048,chrome)
    rod([2.417,3.421,s*4.482],[2.997,3.421,s*4.482],.047,chrome)
    // Rigid helideck rim and edge lights tied to its overhanging structure.
    rod([10.484,4.297,s*2.51],[13.45,7.652,s*2.68],.1,iron)
    rod([5.49,11.412,0],[6.179,7.83,3.23*s],.034,iron)
   }
   // Mast stringers, scanner, slim whip aerials and the foredeck winch heads.
   rod([5.519,10.514,-1.914],[5.519,10.514,1.914],.087,ink)
   for(const s of [-1,1]){
    rod([5.519,9.361,0],[5.519,10.503,1.774*s],.053,iron)
    rod([5.519,10.501,1.772*s],[5.383,12.644,1.816*s],.036,chrome)
    beacon(5.519,10.731,1.271*s,1.19,lamp)
    cyl(12.951,3.379,1.194*s,.417,.308,ink)
    cyl(12.951,3.783,1.194*s,.269,.568,chrome)
    cyl(12.951,4.033,1.194*s,.365,.077,ochre)
   }
   cyl(6.914,9.31,0,.169,1.421,iron)
   box(6.914,10.061,0,.655,.212,2.718,cream)
   beacon(5.499,12.534,-.05,1.386,port)
   box(2.612,4.432,0,.387,3.28,2.168,iron)
   box(2.397,4.362,0,.146,3.018,1.979,0x98a9a9)
   box(2.235,5.108,0,.188,1.128,1.482,0x254a5b,3)
   for(let i=0;i<8;i++){
    const a=i*tau/8
    beacon(11.89+3.527*Math.cos(a),8.061,3.502*Math.sin(a),1.045,green)
   }
  }else{
   // Rescue launch. Its existing rubber collar carries a braided safety line.
   for(const s of [-1,1]){
    const stations=[[-10.62,6.06],[-7.27,6.22],[-3.713,6.214],[-.116,6.131],[3.156,5.932],[6.324,5.143]]
    let prev
    for(const [x,r] of stations){
     const here=[x,4.051,r*s]
     box(x,3.832,r*s,.439,.638,.568,rubber,2)
     if(prev)chain([prev,[(x+prev[0])*.5,3.74,(r*s+prev[2])*.5],here],.069,hemp)
     prev=here
    }
    box(-.517,9.441,3.711*s,10.656,.263,.485,iron)
    box(2.375,9.234,3.737*s,1.269,.181,.361,lamp,4)
    beacon(-3.728,10.06,3.39*s,1.973,s===1?green:port)
    rail([[-8.18,3.29,4.416*s],[-5.718,3.29,4.416*s],[-2.67,3.29,4.416*s],[.238,3.41,4.326*s],[3.81,3.61,4.129*s]],1.144,.079)
    box(-6.856,5.074,2.862*s,.623,1.532,1.544,iron)
    lifering(-6.88,5.127,3.641*s,.821)
    box(1.88,5.052,3.617*s,2.632,1.52,.437,iron)
    for(let i=-2;i<=2;i++)box(1.88,5.052+i*.25,3.889*s,2.426,.081,.148,chrome)
   }
   rod([-5.215,9.64,0],[-5.021,13.177,0],.115,iron)
   rod([-5.021,12.483,0],[-3.821,11.547,0],.116,iron)
   beacon(-5.021,13.221,0,1.52,lamp)
   box(-4,11.98,0,1.14,.273,1.36,ink)
   box(-4,12.292,0,1.236,.414,3.732,cream)
  }
  for(const shape of [cube,rounded,pipe,wire,wheel,hoop])shape.dispose()
  // Keep existing geometry identity and all positions, indices and texture UVs.
  // No added material groups, so the shadow and mirror passes also stay batched.
  function join(attr,tail,stride){
   const a=g.attributes[attr]
   const b=new Float32Array(count*stride+tail.length)
   if(a)b.set(a.array)
   b.set(tail,count*stride)
   g.setAttribute(attr,new T.BufferAttribute(b,stride))
  }
  join('position',pos,3);join('normal',norm,3);join('uv',coords,2);join('servicePart',aux,4)
  const original=g.index.array,whole=new Uint32Array(original.length+index.length)
  whole.set(original);whole.set(index,original.length)
  g.setIndex(new T.BufferAttribute(whole,1))
  g.computeBoundingBox();g.computeBoundingSphere()
 }
 function enamel(m,fromMesh,profile){
  const before=m.onBeforeCompile,tag=m.customProgramCacheKey(),u=water.material.uniforms
  m.metalness=.218;m.roughness=.586
  if(m.map)m.map.anisotropy=Math.min(6,renderer.capabilities.getMaxAnisotropy())
  m.customProgramCacheKey=()=>tag+'-inshore-03'
  m.onBeforeCompile=function(sh,r){
   before.call(this,sh,r)
   for(const id of ['sunDir','solarTone','waterLook','skyTex'])sh.uniforms[id]=u[id]
   sh.uniforms.deckFrame={value:fromMesh}
   sh.uniforms.houseCut={value:new T.Vector4(...profile.house)}
   sh.uniforms.boatType={value:profile.kind}
   const vars=`
    varying vec3 yardP;
    varying vec4 yardGear;
    varying float fleet;
    varying vec2 gearUV;
    uniform float boatType;
   `
   sh.vertexShader='attribute vec4 servicePart;uniform mat4 deckFrame;\n'+vars+sh.vertexShader
    .replace('#include <begin_vertex>',`#include <begin_vertex>
     yardP=(deckFrame*vec4(position,1.)).xyz;
     yardGear=servicePart;gearUV=uv;
     // Only stationary fishing boats vary by berth.
     fleet=boatType<.5?fract(dot(modelMatrix[3].xz,vec2(.72819,.11209))):.36;`)
   sh.fragmentShader=vars+`
    uniform vec4 houseCut,waterLook;
    uniform vec3 sunDir,solarTone;
    uniform sampler2D skyTex;
    float mill(vec2 v){
     vec3 p=fract(v.xyx*vec3(.1031,.11369,.13787));
     p+=dot(p,p.yzx+19.19);
     return fract((p.x+p.y)*p.z);
    }
    float roll(vec2 v){
     vec2 i=floor(v),a=fract(v);a=a*a*(3.-2.*a);
     return mix(mix(mill(i),mill(i+vec2(1.,0.)),a.x),
           mix(mill(i+vec2(.0,1.)),mill(i+vec2(1.,1.)),a.x),a.y);
    }
    float within(float x,float a,float b,float q){
     return smoothstep(a-q,a+q,x)*(1.-smoothstep(b-q,b+q,x));
    }
    vec3 pane(vec3 v,vec3 N,float night){
     vec3 d=normalize((vec4(reflect(-v,N),.0)*viewMatrix).xyz);
     float cosSun=clamp(dot(d,sunDir),0.,1.);
     float h=max(d.y,.0);
     float y=.516+(h-sunDir.y)*(.353+.123*waterLook.y);
     y=mix(y,.514+h*.429,smoothstep(.15,.34,sunDir.y));
     float x=waterLook.x>.5?.618:.705;
     if(waterLook.x>1.5){
      x=.6;y=waterLook.x>2.5?.505+h*.74:.501+asin(clamp(h,.0,.9999))*.318309886;
     }
     vec2 skyUV=vec2(x+(atan(d.x,-d.z)-atan(sunDir.x,-sunDir.z))*.15915494,max(.505,y));
     vec3 sky=texture2D(skyTex,skyUV).rgb;
     vec3 tide=mix(vec3(.022,.051,.072),vec3(.114,.302,.348),smoothstep(-.41,0.,d.y));
     vec3 view=mix(tide,sky*sky,smoothstep(-.08,.135,d.y));
     view*=1.-.83*night;
     float fresnel=pow(1.-max(.0,dot(v,N)),3.);
     view+=solarTone*(.4*pow(cosSun,4.)+3.2*pow(cosSun,123.));
     return vec3(.422,.78,.86)*view*(.33+.63*fresnel);
    }
   `+sh.fragmentShader
    .replace('#include <color_fragment>',`#include <color_fragment>
     vec3 hullP=yardP;
     float height=hullP.y;
     float side=abs(hullP.z);
     float hPixel=clamp(.6*fwidth(height),.006,.216);
     float y=height;
     float dusk=1.-smoothstep(.034,.086,sunDir.y);
     float wet=1.-smoothstep(.028,.71,y);
     float gray=dot(diffuseColor.rgb,vec3(.24,.61,.15));
     float glass=0.,tire=0.,led=0.,heated=0.;
     float fleck=mill(floor((hullP.xz+vec2(height*.31,height)) * 32.));
     float nearWeight=1.-smoothstep(.025,.102,hPixel);
     fleck=mix(.5,fleck,nearWeight);
     float runoff=roll(vec2(hullP.x+hullP.z*.7,y*.032)*8.87);
     float oxide=roll((vec2(hullP.x+.745*hullP.z,height)*2.54)+vec2(fleet));
     if(yardGear.a>.5){
      diffuseColor.rgb=yardGear.rgb;
      if(yardGear.a<1.5){
       diffuseColor.rgb*=.80+.32*oxide+.10*fleck;
      }else if(yardGear.a<2.5){
       tire=1.;
       float t=gearUV.x*36.;
       float tread=step(.32,fract(t))*float(fwidth(t)<.53);
       diffuseColor.rgb+=vec3(.004,.006,.009)*(.4+oxide+.33*tread);
      }else if(yardGear.a<3.5){
       glass=1.;
      }else if(yardGear.a<4.5){
       led=.86+2.25*waterLook.y+2.16*dusk;
      }else if(yardGear.a<5.5){
       vec2 mesh=vec2(gearUV.x*12.+gearUV.y*6.,gearUV.x*12.-gearUV.y*6.);
       vec2 check=abs(fract(mesh)-.5);
       float strand=(1.-smoothstep(.08,.23,min(check.x,check.y)))*(1.-smoothstep(.16,.7,fwidth(mesh.x)));
       diffuseColor.rgb*=.42+.87*strand+.32*oxide;
      }else{
       float wrap=step(.78,fract(gearUV.x*4.+.365));
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.849,.819,.705),wrap);
      }
     }else{
      float apron=within(hullP.x,houseCut.x,houseCut.y,.075)*within(height,houseCut.z,houseCut.w,.073);
      float pressure=1.-smoothstep(.053,.218,gray);
      glass=apron*pressure;
      vec3 basecoat=diffuseColor.rgb;
      if(boatType<.5){
       // Mineral blue, oxide red and green enamels. Keep the bow chine lighter.
       vec3 paint=fleet<.294?vec3(.018,.128,.147):fleet<.51?vec3(.262,.055,.021):
                   fleet<.78?vec3(.014,.075,.149):vec3(.023,.118,.256);
       float blue=smoothstep(.004,.078,diffuseColor.b-diffuseColor.r)*within(height,-1.2,2.91,.071);
       float waterline=smoothstep(.151-hPixel,.151+hPixel,height);
       vec3 coat=mix(vec3(.216,.044,.014),paint,waterline)*(.52+gray*3.47);
       float stripe=within(height,.173,.225,hPixel);
       coat=mix(coat,vec3(.96,.579,.124),stripe*.86);
       basecoat=mix(basecoat,coat,blue);
       float roof=within(height,4.652,4.973,.037)*step(-3.2,hullP.x)*step(hullP.x,1.52);
       basecoat=mix(basecoat,paint*.71,roof*.847);
       float wood=within(height,1.542,2.291,.079)*smoothstep(.016,.098,diffuseColor.r-diffuseColor.b);
       float planks=fract(hullP.z*4.72);
       basecoat*=1.-wood*(.15*(1.-smoothstep(.01,.11,min(planks,1.-planks)))+.037);
       float bottom=1.-smoothstep(1.66,2.21,height);
       basecoat*=1.-.226*step(side,1.65)*bottom;
       heated=exp(-8.7*abs(height-4.544))*.74;
      }else if(boatType<1.5){
       float crane=step(height,7.31)*step(hullP.x,2.55)*step(1.73,height);
       // Distinguish the crane enamel from oxide primer on the shell.
       float safety=smoothstep(.084,.31,diffuseColor.r-diffuseColor.b)*crane;
       vec3 ochre=vec3(.828,.36,.039)*(.52+1.16*gray);
       basecoat=mix(basecoat,ochre,safety);
       float bands=within(y,2.057,2.204,hPixel)+within(y,3.693,3.82,hPixel);
       basecoat=mix(basecoat,vec3(.035,.052,.059),crane*min(bands,1.));
       if(hullP.x>8.43&&height>7.51){
        float r=length(hullP.xz-vec2(11.91,0.));
        float rim=within(r,2.693,2.831,hPixel);
        float H=within(abs(hullP.x-11.91),.598,.913,hPixel)*within(side,.0,1.583,hPixel);
        H+=step(abs(hullP.x-11.91),.74)*step(side,.155);
        vec3 mat=mix(vec3(.028,.131,.114),vec3(.79,.54,.095),rim);
        mat=mix(mat,vec3(.723,.769,.699),clamp(H,0.,1.));
        basecoat=mix(basecoat,mat,smoothstep(7.58,7.75,height)*step(r,4.029));
       }
       // Primer, reflected light and dirty rain lines on the rolled shell.
       float shellSide=smoothstep(3.94,4.42,side)*(1.-smoothstep(2.27,2.83,y));
       vec3 primer=vec3(.298,.055,.026)*(.684+.413*gray+.231*oxide-.23*runoff);
       basecoat=mix(basecoat,primer,.68*shellSide);
       float boot=within(height,.103,.227,hPixel)*step(2.23,side);
       basecoat=mix(basecoat,vec3(.873,.648,.274),boot*.91);
       float mark=(height-.68)/.214;
       float extent=mix(.124,.231,mod(floor(mark+.5),2.));
       float draft=within(hullP.x,7.219-extent,7.219+extent,hPixel)*within(mark,-.49,5.49,.095);
       draft*=1.-smoothstep(.078,.156+hPixel*3.,abs(fract(mark+.5)-.5));
       basecoat=mix(basecoat,vec3(.875,.806,.635),.94*draft*shellSide*(1.-smoothstep(.044,.109,hPixel)));
       float plates=step(height,.78)*smoothstep(.4,.49,height)*step(abs(hullP.z),4.129);
       float seam=step(.977,fract(hullP.x*.521))+step(.982,fract(hullP.z*.67));
       basecoat*=1.-plates*(.53+.117*seam);
       vec2 winch=abs(hullP.xz-vec2(-5.6,0.))-vec2(1.294,1.711);
       float underWinch=1.-smoothstep(-.021,.43,max(winch.x,winch.y));
       basecoat*=1.-.53*plates*underWinch;
       heated=exp(-5.8*abs(height-7.23));
      }else{
       tire=step(y,4.03)*(1.-smoothstep(.01,.041,gray));
       float blue=smoothstep(.07,.34,diffuseColor.b-diffuseColor.r);
       basecoat=mix(basecoat,vec3(.012,.096,.211),blue);
       heated=exp(-3.522*abs(height-8.73));
      }
      float drainage=smoothstep(.61,.946,runoff+.116*fleck)*(.56+.44*oxide);
      float salt=smoothstep(.734,.971,oxide+.15*fleck);
      float mottling=.822+.214*oxide+.185*fleck-.11*drainage;
      diffuseColor.rgb=basecoat*mottling;
      float streak=(.236*drainage+.091*salt)*smoothstep(.023,.127,gray);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.196,.074,.029),streak*(1.-glass));
      diffuseColor.rgb*=.71+.29*smoothstep(-.04,.62,height);
     }`)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     roughnessFactor=(.412+.226*oxide+.075*fleck)*(1.-.487*wet);
     roughnessFactor=mix(roughnessFactor,.719,tire);
     roughnessFactor=mix(roughnessFactor,.151,glass);`)
    .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
     metalnessFactor=mix(metalnessFactor,.427,glass)*(1.-tire*.92);`)
    .replace('#include <opaque_fragment>',`
     vec3 V=normalize(vViewPosition);
     float edge=pow(1.-clamp(dot(normal,V),.0,1.),3.);
     outgoingLight+=vec3(.086,.149,.176)*edge*(1.-.653*tire)*(1.-.63*dusk);
     if(glass>.021){
      float t=(height-houseCut.z)/(houseCut.w-houseCut.z);
      vec3 interior=vec3(1.,.471,.106)*(.021+.14*waterLook.y+.39*dusk)
         *(.059+.35*max(.0,t)+heated*1.43);
      vec3 tint=pane(V,normal,dusk)+interior+vec3(.018,.053,.078)*(.63+.71*t)*(1.-.83*dusk);
      outgoingLight=mix(outgoingLight,tint,.931*glass);
     }
     outgoingLight+=diffuseColor.rgb*led;
     #include <opaque_fragment>`)
  }
  m.needsUpdate=true
 }
 function dress(m,name,size,base,center){
  const profile=profiles[name]
  if(!profile||Math.abs(size.x-profile.length)>.02||base>=0||Math.abs(center.x)>.03)return
  const mount=m.children[0],mesh=mount?.children[0],g=mesh?.geometry
  if(!mesh?.isMesh||!g.index||!g.attributes.uv||g.attributes.servicePart)return
  mount.updateMatrix()
  const frame=mount.matrix.clone()
  appendGear(g,frame,profile.kind)
  enamel(mesh.material,frame,profile)
 }
 return {dress}
})()


;// Deck equipment for the three 60 m coaster plans in modeling/yard.py.
// Coordinates are in ship metres, bow towards -Z. Bake once per load and
// share a single indexed mesh, including lettering and self-lit lenses.
;window.Freight=(()=>{
 const T=THREE,cache=new Map(),sides=[-1,1]
 const white=0xe6e1cc,cream=0xffedcf,slate=0x3c5563,dark=0x152530,
       brass=0xd19749,yellow=0xfebe3b,metal=0x899da7,red=0xbc351d,
       orange=0xff5515,glass=0x0c293b,amber=0xffcc81,rope=0xa7865b
 const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.49,metalness:.23})
 paint.userData.library=true
 maskStructure(paint)
 const mask=paint.onBeforeCompile
 paint.customProgramCacheKey=()=>'coaster-fittings-47'
 paint.onBeforeCompile=(shader,renderer)=>{
  mask(shader,renderer)
  const u=water.material.uniforms
  Object.assign(shader.uniforms,{freightTone:u.waterLook,freightGrain:u.grain,freightSun:u.sunDir,
   freightIron:{value:Baylight.paint.oxidized||Baylight.paint.quay}})
  shader.vertexShader='attribute float lens; varying float lampPower;varying vec3 fitting;\n'+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\nlampPower=lens;fitting=position;')
  shader.fragmentShader='varying float lampPower; varying vec3 fitting; uniform vec4 freightTone;uniform vec3 freightSun;uniform sampler2D freightGrain,freightIron;\n'+shader.fragmentShader
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec2 metalUV=vec2(fitting.z+.662*fitting.x,fitting.y+.252*fitting.x);
    vec3 abrasion=texture2D(freightIron,metalUV*.38).rgb;
    float coarse=texture2D(freightGrain,metalUV*vec2(.128,.046)).r;
    float lum=dot(diffuseColor.rgb,vec3(.26,.62,.12));
    float plate=smoothstep(.039,.28,lum)*(1.-step(.5,lampPower));
    float dark=1.-smoothstep(.013,.058,lum);
    float spot=smoothstep(.546,.826,.6*abrasion.r+.44*coarse)*plate;
    diffuseColor.rgb*=.78+.273*abrasion.r+.152*coarse;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.24,.081,.028),.6*spot);`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=clamp(.33+.215*dark+.145*spot+.149*coarse,.218,.72);`)
   .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
    metalnessFactor=.36-.226*spot-.136*dark;`)
   .replace('#include <opaque_fragment>',`
    vec3 reflected=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
    float glint=pow(clamp(dot(reflected,freightSun),.0,1.),56.);
    float day=smoothstep(.036,.096,freightSun.y);
    outgoingLight+=vec3(.233,.171,.103)*day*glint*(.79-.57*dark);
    outgoingLight+=diffuseColor.rgb*lampPower*(.21+.91*freightTone.y);
    #include <opaque_fragment>`)
 }

 // Preserve the source material and its clipping pass when changing quality.
 // The high preset adds rippled water light along the lower courses and
 // the shadows cast by the bridge wings, chocks and boarding ladders.
 const finishes=new WeakMap()
 function finish(material,box){
  if(!material||!material.userData.library)return material
  if(finishes.has(material))return finishes.get(material)
  const m=material.clone(),base=material.onBeforeCompile
  m.customProgramCacheKey=()=>material.customProgramCacheKey()+'-maritime-47'
  m.onBeforeCompile=(sh,r)=>{
   base.call(material,sh,r)
   if(box){
    // A missing neighbour exposes an inner-bay side. Read the panel from
    // the outward face normal, so the lettering reads correctly on both sides.
    sh.fragmentShader=sh.fragmentShader
     .replace('panel.x*sign(p.x)*1.019','panel.x*sign(loadNormal.x)*1.019')
     .replace('step(4.79,abs(p.x))*smoothstep(.12,.91,abs(loadNormal.x))',
       'smoothstep(.12,.91,abs(loadNormal.x))')
     .replace('float ribs=smoothstep(.03,.051,abs(p.x)-4.835);',
      'float ribs=mix(fold,smoothstep(.03,.051,abs(p.x)-4.835),step(4.79,abs(p.x)));')
     .replace('#include <opaque_fragment>',`
      float corner=abs(panel.x);
      float contact=exp(-abs(panel.y+.476)*16.);
      float ribShadow=exp(-abs(line-.247)*15.);
      float gasket=smoothstep(.413,.491,corner);
      float foot=exp(-abs(p.y-4.896)*3.);
      float tint=1.-.171*contact-.077*foot-.154*gasket-.109*printMask*ribShadow;
      float selvedge=1.-smoothstep(.012,.043+fwidth(line),abs(line-.171));
      outgoingLight*=tint;
      outgoingLight+=vec3(.031,.027,.023)*selvedge*printMask*(1.-grease)*smoothstep(.081,.71,abs(dot(normal,normalize(vViewPosition))));
      #include <opaque_fragment>`)
   }else{
    sh.fragmentShader=sh.fragmentShader
     .replace('#include <opaque_fragment>',`
      // Slow reflected light fans across steel below the rubbing strake.
      vec2 sheenUV=vec2(p.z+p.x*.45,h);
      vec2 drift=texture2D(grain,(sheenUV*vec2(1.34,1.91)+vec2(.435,-.52)*mood.w)/256.).rg;
      vec2 poolUV=vec2(sheenUV.x*1.7,h*4.34)+drift*1.34;
      float shimmer=texture2D(grain,(poolUV-vec2(.593,.71)*mood.w)/256.).b;
      float waves=pow(1.-smoothstep(.02,.31,abs(shimmer-.48)),2.);
      float reflectedBand=exp(-max(.0,h-.33)*1.184)*shell;
      float bevel=pow(1.-max(.0,min(1.,dot(eye,normal))),2.);
      float structureShade=1.-.36*exp(-abs(h-4.51)*13.)*shell;
      structureShade*=1.-.33*exp(-abs(h-11.29)*3.1)*cabin;
      float ladders=1.-smoothstep(.34,.724,abs(p.z-9.705));
      structureShade*=1.-.315*ladders*shell*sideMask;
      float socket=length(vec2(abs(p.z+26.),abs(level-4.08)));
      structureShade*=1.-.365*(1.-smoothstep(.43,.914,socket))*shell;
      // Keep a soft contact strip below the cap rail and the load line.
      float strake=exp(-abs(level-4.67)*7.4);
      float band=exp(-abs(h-3.58)*20.)*(1.-smoothstep(7.95,8.18,abs(p.z+3.)));
      structureShade*=1.-shell*(.23*strake+.245*band);
      outgoingLight*=structureShade;
      vec3 bounce=mix(vec3(.062,.167,.179),vec3(.36,.257,.119),.71*mood.y);
      outgoingLight+=bounce*day*reflectedBand*(.078+.641*waves)*(.46+.56*bevel);
      float wetline=(1.-smoothstep(.015,.094+width*.17,abs(h-.293-.096*drift.x)))*shell;
      outgoingLight+=vec3(.053,.068,.065)*wetline*(.26+.74*day);
      #include <opaque_fragment>`)
   }
  }
  finishes.set(material,m)
  return m
 }
 const cube=new T.BoxGeometry(),drum=new T.CylinderGeometry(1,1,1,10),
       pole=new T.CylinderGeometry(1,1,1,5,1,true),sphere=new T.SphereGeometry(1,10,7),
       tire=new T.TorusGeometry(1,.23,6,16),hoop=new T.TorusGeometry(1,.081,4,14),
       rubrail=new T.CylinderGeometry(1,1,1,24)
 const up=new T.Vector3(0,1,0),east=new T.Vector3(1,0,0),aft=new T.Vector3(0,0,1)
 const turn=(axis,angle)=>new T.Quaternion().setFromAxisAngle(axis,angle)
 const across=turn(up,Math.PI/2),flat=turn(east,Math.PI/2)
 function build(load){
  const pos=[],norm=[],col=[],idx=[],em=[]
  const p=new T.Vector3(),n=new T.Vector3(),tint=new T.Color(),dir=new T.Vector3(),q=new T.Quaternion()
  function add(shape,x,y,z,w,h,d,color,rot,light=0){
   const {position,normal}=shape.attributes,index=shape.index.array,base=pos.length/3
   tint.setHex(color)
   for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i).set(p.x*w,p.y*h,p.z*d)
    n.fromBufferAttribute(normal,i).set(n.x/w,n.y/h,n.z/d).normalize()
    if(rot){p.applyQuaternion(rot);n.applyQuaternion(rot)}
    pos.push(x+p.x,y+p.y,z+p.z);norm.push(n.x,n.y,n.z)
    // Contact darkening under ledges, vents, folded sheet and railings.
    const k=.91+.09*n.y
    col.push(tint.r*k,tint.g*k,tint.b*k);em.push(light)
   }
   for(let i=0;i<index.length;i++)idx.push(base+index[i])
  }
  function box(...args){add(cube,...args)}
  function cyl(x,y,z,r,h,c,rot,light){add(drum,x,y,z,r,h,r,c,rot,light)}
  function bar(a,b,r,color,rect=false){
   dir.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
   const h=dir.length()
   q.setFromUnitVectors(up,dir.normalize())
   add(rect?cube:pole,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,h,r,color,q)
  }
  function ring(x,y,z,r,c,rot,heavy=false){
   add(heavy?tire:hoop,x,y,z,r,r,r,c,rot)
  }
  function beacon(x,y,z,color){
   cyl(x,y,z,.17,.16,dark)
   cyl(x,y+.21,z,.133,.24,color,null,3.5)
   cyl(x,y+.35,z,.16,.055,metal)
  }
  // Follow the original sheer and stations rather than floating more straight
  // handrails above the stem. Shear the plates in local y so posts stay plumb.
  function guard(s,stations,paint){
   for(let j=1;j<stations.length;j++){
    const [z,w]=stations[j-1],[zz,ww]=stations[j]
    const sheer=u=>4.85+Math.max(0,-u-16)**2*.008+Math.max(0,u-19)*.034
    const h=sheer(z),hh=sheer(zz),span=Math.hypot(zz-z,ww-w)
    const angle=turn(up,Math.atan2((ww-w)*s,zz-z))
    const point=(f,y,out=0)=>[s*(w+(ww-w)*f+out*(zz-z)/span),h+(hh-h)*f+y,z+(zz-z)*f-out*(ww-w)/span]
    function plate(f,y,t,b,l,c){
     const base=pos.length
     add(cube,...point(f,y),t,b,l,c,angle)
     for(let k=0;k<cube.attributes.position.count;k++){
      const row=base+3*k,grade=(hh-h)/span
      pos[row+1]+=cube.attributes.position.getZ(k)*l*grade
      if(norm[row+1]!==0){
       // Inverse-transpose of the local y shear for the cap rail.
       n.set(0,norm[row+1],-norm[row+1]*grade).normalize().applyQuaternion(angle)
       norm[row]=n.x;norm[row+1]=n.y;norm[row+2]=n.z
      }
     }
    }
    plate(.5,.47,.148,1.036,span+.026,paint)
    plate(.5,.993,.204,.097,span+.052,cream)
    plate(.5,.066,.177,.084,span+.023,slate)
    for(let k=0;k<Math.ceil(span/1.55);k++){
     const f=(k+.5)/Math.ceil(span/1.55)
     bar(point(f,.084,-.31),point(f,.973,-.095),.108,metal,true)
    }
    if(span>2.3){
     // Chock throat with a rolled lip, normal to this strake.
     const plane=turn(up,s*Math.PI/2).premultiply(angle)
     add(sphere,...point(.5,.55,.077),.405,.179,.043,dark,plane)
     add(hoop,...point(.5,.55,.106),.424,.199,.47,metal,plane)
     add(hoop,...point(.5,.55,.119),.373,.151,.476,slate,plane)
     for(const f of [.5-.146/span,.5+.146/span])
      bar(point(f,.354,.076),point(f,.217,.077),.021,0x9c6940,true)
    }
   }
  }
  function lifebelt(x,y,z){
   ring(x,y,z,.37,orange,across,true)
   for(const t of sides){
    box(x,y+.37*t,z,.18,.18,.14,white)
    box(x,y,z+.37*t,.18,.14,.18,white)
   }
  }
  // Raised steel characters laid along each broadside. Each side reads
  // left to right from outside, independent of the ship's berth rotation.
  const glyph={
   A:['00 24 40','12 32'],B:['00 04 34 43 32 02','32 41 30 00'],
   E:['44 04 00 40','02 32'],I:['04 44','24 20','00 40'],
   L:['04 00 40'],O:['01 03 14 34 43 41 30 10 01'],
   R:['00 04 34 43 32 02','22 40'],S:['44 14 03 12 32 41 30 00'],
   T:['04 44','24 20']
  }
  const name=load==='holds'?'OREL':load==='tanker'?'SOLAR':'BALTIS'
  for(const s of sides){
   const x=6.024*s
   for(let i=0;i<name.length;i++)for(const path of glyph[name[i]]){
    let prev
    for(const point of path.split(' ')){
     const next=[x,2.22+point[1]*.225,-7-s*((i-name.length*.5)*1.11+.21+point[0]*.17)]
     if(prev)bar(prev,next,.106,cream,true)
     prev=next
    }
   }
   guard(s,[[-30,.12],[-29,1.93],[-27.4,3.52],[-25,4.76],[-21,5.6]],white)
   guard(s,[[25,5.7],[28,4.99],[29.6,3.72],[30,2.02]],slate)
   // Rubbing rail return, open drainage slots and brackets along the gangway.
   for(const [a,b] of [[-20.95,-16],[-16,-12],[-12,9.23],[10.14,15],[15,21],[21,25]]){
    const foot=z=>[s*(z<-18?5.6:z<-14?5.95:z>23?5.7:z>18?5.94:6),
                   4.99+Math.max(0,-z-16)**2*.008+Math.max(0,z-19)*.034,z]
    bar(foot(a),foot(b),.098,slate,true)
   }
   for(const z of [-9.75,-7.5,-3,-.75,3.75,6,10.5,12.75]){
    bar([s*5.933,4.889,z],[s*5.95,5.83,z],.072,metal,true)
    bar([s*5.723,4.893,z],[s*5.95,5.55,z],.062,metal,true)
    box(s*5.993,4.955,z,.107,.224,.171,white)
   }
   // Plimsoll disc and seasonal load lines.
   ring(x,1.94,7,.35,white,across)
   box(x,1.94,7,.06,.061,1.1,white)
   box(x,1.94,6,.06,.998,.065,white)
   for(let j=0;j<5;j++)box(x,1.46+.24*j,5.8,.06,.058,.44,white)

   // Deck runoff and a service ladder, registered to the rust atlas on the
   // shell. Wall tubes are just proud of the actual 6 m half-beam.
   const athwart=turn(aft,Math.PI/2)
   for(const [u,h] of [[-11.64,4.51],[-4.42,4.11],[1.38,4.1],[13.52,4.28]]){
    cyl(s*6.025,h,u,.177,.127,slate,athwart)
    cyl(s*6.096,h,u,.13,.027,0x0b151a,athwart)
    ring(s*6.11,h,u,.146,metal,across)
   }
   const ladderZ=9.68
   for(const a of sides){
    const z=ladderZ+a*.388
    bar([6.172*s,.81,z],[6.172*s,4.85,z],.043,slate)
    for(const h of [1.01,2.53,4.41])box(6.071*s,h,z,.243,.097,.133,metal)
    bar([s*6.172,4.85,z],[s*6.172,5.61,z],.048,yellow)
    bar([s*6.172,5.61,z],[s*5.99,5.84,z],.047,yellow)
    box(s*6.01,4.61,z,.089,.186,.216,yellow)
   }
   for(let j=0;j<13;j++)bar([6.176*s,.94+.308*j,ladderZ-.388],[6.176*s,.94+.308*j,ladderZ+.388],.032,j%4?metal:yellow)
   for(const a of sides){
    const u=a<0?-21:23
    const y=a<0?5.08:5.02
    const w=a<0?5.52:5.74
    box(s*w,y,u,.492,.167,1.65,slate)
    box(s*w,y+.095,u,.537,.043,1.61,metal)
    for(const b of sides){
     cyl(s*w,y+.341,u+b*.472,.166,.498,slate)
     for(const dy of [.139,.552])cyl(s*w,y+dy,u+b*.472,.19,.057,metal)
    }
    bar([s*w,y+.605,u-.654],[s*w,y+.605,u+.654],.082,yellow)
   }
   // Bulwark station marks and galvanized water main along the access deck.
   bar([s*5.36,5.09,-19.12],[s*5.36,5.09,13.76],.069,0x9e4227)
   for(let i=0;i<11;i++){
    const z=-18.83+i*3.16
    box(5.36*s,4.969,z,.14,.25,.092,slate)
    cyl(5.36*s,5.09,z,.093,.089,metal,flat)
   }
   for(const u of [-16.26,11.31]){
    cyl(s*5.36,5.473,u,.099,.84,red)
    cyl(s*5.36,5.93,u,.173,.091,brass)
    ring(s*5.36,6.07,u,.19,red,flat)
    bar([s*5.36,5.949,u],[s*5.36,6.07,u],.039,metal)
    bar([s*5.36,6.07,u-.19],[s*5.36,6.07,u+.19],.029,red)
    cyl(s*5.45,5.58,u,.102,.245,red,athwart)
    cyl(s*5.616,5.58,u,.117,.098,brass,athwart)
   }
   // Tangent to the raked bow between stations -27.4 and -25.
   const face=turn(up,s*2.053)
   function shell(dy,dz,out){
    return [s*(4.165+.517*dz+.079*dy+out*.887),4.08+dy,-26+dz-out*.464]
   }
   cyl(...shell(0,0,.04),.64,.29,slate,turn(aft,Math.PI/2).premultiply(turn(up,s*.482)))
   ring(...shell(0,0,.21),.49,metal,face,true)
   add(sphere,...shell(0,0,.17),.48,.44,.14,dark,face)
   bar(shell(.12,0,.21),shell(-1.33,-.37,.28),.174,dark)
   bar(shell(-1.32,-.91,.28),shell(-1.32,.17,.28),.21,slate)
   for(const a of sides){
    const z=-.37+.46*a
    bar(shell(-1.4,z,.28),shell(-.71,z+.12*a,.27),.28,dark,true)
    bar(shell(-1.11,z,.32),shell(-.71,z+.12*a,.27),.19,metal,true)
   }
   // Forecastle chain stoppers, gypsies, brake wheels and mooring capstans.
   const axle=turn(aft,Math.PI/2)
   box(2.1*s,5.83,-24.72,1.53,.34,2.09,slate)
   for(const dx of [-.7,.7])cyl(s*(2.1+dx),6.42,-24.62,.53,.13,red,axle)
   cyl(s*3.04,6.42,-24.62,.21,.44,dark,axle)
   ring(s*3.31,6.42,-24.62,.38,yellow,across)
   for(const a of sides)bar([s*3.31,6.12,-24.62-.23*a],[s*3.31,6.72,-24.62+.23*a],.04,yellow)
   bar([s*2.1,6.53,-25.1],[s*2.34,6.03,-26.57],.105,dark)
   cyl(s*2.34,5.92,-26.57,.38,.26,dark)
   ring(s*2.34,6.04,-26.57,.36,metal,flat)
   for(const [z,h] of [[-22.7,5.24],[28.38,5.18]]){
    cyl(s*1.22,h+.13,z,.56,.25,slate)
    cyl(s*1.22,h+.49,z,.32,.59,metal)
    cyl(s*1.22,h+.84,z,.47,.13,yellow)
    cyl(s*1.22,h+.95,z,.18,.1,dark)
   }
   for(const z of [-26,17]){
    const y=z<0?11.37:17.51
    beacon(s*1.59,y+.12,z,amber)
    bar([0,y-1.07,z],[s*1.52,y,z],.051,metal)
    box(s*1.13,y-.2,z,.49,.31,.27,dark)
    box(s*1.13,y-.2,z-.15,.39,.21,.05,amber,null,2.4)
   }
   bar([s*1.74,13.71,-26],[s*1.74,15.37,-26],.038,dark)
   bar([s*1.58,19.51,17],[s*1.58,21.32,17],.036,dark)
   bar([s*4.37,13.93,19.45],[0,19.51,17],.021,slate)
   // Accommodation: framed weathertight doors, gallery rails, deck lamps,
   // fire stations and outboard liferaft cradles.
   for(let j=0;j<3;j++){
    const y=4.85+j*2.22,w=4.21-.105*j,z=20+s*4.67
    box(s*(w+.04),y+1.02,16.2,.125,1.87,.76,slate)
    box(s*(w+.12),y+1.02,16.2,.078,1.77,.665,white)
    cyl(s*(w+.17),y+1.42,16.2,.203,.05,glass,axle)
    ring(s*(w+.2),y+1.42,16.2,.204,metal,across)
    box(s*(w+.22),y+.92,16.33,.102,.066,.25,brass)
    box(s*(w+.11),y+1.75,19.95,.29,.092,7.1,metal)
    // Sills stand proud of the original cabin panes and catch low sun.
    for(let k=0;k<5;k++){
     const u=17+1.47*k
     box(s*(w+.079),y+.936,u,.163,.048,.79,metal)
     box(s*(w+.047),y+1.279,u-.358,.11,.737,.059,slate)
     box(s*(w+.047),y+1.279,u+.358,.11,.737,.059,slate)
     box(-3+k*1.5,y+.921,20+s*4.465,.867,.068,.173,metal)
    }
    box(0,y+1.75,20+s*4.5,7.12,.092,.3,metal)
    box(s*(w+.16),y+1.02,18.96,.32,.69,.45,red)
    box(s*(w+.33),y+1.08,18.96,.035,.22,.23,cream)
    box(s*4.59,y+1.99,16.23,.34,.12,.58,slate)
    box(s*4.59,y+1.89,16.23,.28,.09,.5,amber,null,2.7)
    for(const u of [15.31,24.69]){
     bar([s*4.9,y+1.56,u],[s*4.25,y+2.11,u],.073,metal,true)
     if(j===2)bar([s*4.9,y+1.56,u],[s*(u<20?5.66:4.9),y+2.11,u],.097,white,true)
    }
    for(const h of [.52,1.03])bar([-4.91,y+h,z],[4.91,y+h,z],.035,h>.8?yellow:white)
    for(let i=-2;i<=2;i++)bar([i*1.87,y,z],[i*1.87,y+1.03,z],.041,white)
    if(j!==0){
     lifebelt(s*5.01,y+.77,17.92)
     box(s*4.52,y+.17,22.91,.81,.21,1.48,slate)
     cyl(s*4.55,y+.63,22.91,.36,1.39,white,flat)
     for(const a of sides)cyl(s*4.55,y+.63,22.91+a*.43,.376,.079,dark,flat)
    }
    if(j<2){
     bar([s*5.67,y+.01,19],[s*5.67,y+2.21,21.7],.114,slate,true)
     for(let i=0;i<4;i++)bar([s*5.68,y+.73*i,19+i*.9],[s*5.68,y+.93+.73*i,19+i*.9],.042,white)
    }
   }
   // Wing braces, aft gallery drain and the two outboard flybridge screens.
   bar([s*4.71,10.59,18.39],[s*5.77,11.44,18.39],.17,white,true)
   box(s*5.422,11.91,17.96,.117,.69,3.57,slate)
   box(s*5.492,12.241,17.96,.096,.066,3.57,white)
   bar([s*4.24,4.91,24.26],[s*4.24,11.38,24.26],.078,slate)
   for(let j=0;j<3;j++)box(s*4.29,5.447+2.22*j,24.26,.228,.094,.225,white)
   for(const z of [16.62,17.93,19.24]){
    bar([s*5.46,12.34,z-.41],[s*5.753,13.58,z+.106],.026,dark)
    bar([s*5.752,13.58,z+.106],[s*5.57,12.773,z+.106],.036,dark)
   }
   // Bridge wing running lights, wiper arms and floodlights.
   box(s*5.56,12.03,15.65,.51,.47,1.08,dark)
   box(s*5.86,12.03,15.55,.14,.29,.64,s>0?0x24ee6b:0xff371a,null,2.1)
   for(let i=0;i<5;i++){
    const u=i+.5
    bar([s*u*1.076,12.28,15.115],[s*(u*1.12+.28),13.34,14.87],.029,dark)
    bar([s*(u*1.12+.28),13.4,14.85],[s*(u*1.12+.28),12.56,15.03],.033,dark)
   }
   box(s*5.71,13.66,17.83,.41,.144,6.38,slate)
   for(const z of [15.42,20.15]){
    box(s*5.22,14.14,z,.17,.41,.16,metal)
    box(s*5.22,14.39,z,.49,.39,.42,dark)
    box(s*5.22,14.39,z+(z<17?-.22:.22),.42,.29,.061,amber,null,2.5)
   }
   bar([s*5.71,14.7,14.99],[s*5.71,14.7,20.69],.039,white)
   for(let i=0;i<4;i++)bar([s*5.71,13.93,14.99+i*1.9],[s*5.71,14.71,14.99+i*1.9],.043,metal)
   // Ventilator grilles and a striped lower collar for the receiver.
   box(s*4.63,14.21,18.9,.85,.5,1.09,metal)
   box(s*4.63,14.46,18.9,.72,.033,.97,dark)
   for(let i=0;i<7;i++)box(s*4.63,14.51,18.48+i*.14,.78,.078,.056,white)
   cyl(s*2.46,14.58,19.11,.442,.086,slate)
   // Lifeboat davit sheaves and falls.
   for(const z of [24.96,28.76]){
    cyl(s*3.74,8.08,z,.24,.28,slate,axle)
    bar([s*3.74,8.05,z],[s*3.74,6.55,z+(z<26?.35:-.35)],.044,dark)
    bar([s*2.22,6.51,z],[s*3.14,8.09,z],.09,metal)
   }
   add(rubrail,s*3.71,6.36,26.81,.939,.095,2.22,dark)
   box(s*4.29,7.03,26.91,.081,.38,1.04,dark)
   box(s*4.34,7.03,26.91,.027,.294,.948,glass)
   box(s*4.36,7.03,26.91,.035,.31,.05,metal)
   box(s*3.71,7.31,26.91,1.2,.13,1.34,orange)
   lifebelt(s*4.66,6.46,26.91)
   for(const a of sides){
    box(s*3.71,7.024,26.91+a*.843,.674,.222,.093,glass)
    // Flat retroreflective tape tangent to the rescue capsule.
    box(s*4.422,6.543,26.81+a*1.227,.073,.163,.241,cream,turn(up,-s*a*.267))
    bar([s*4.565,6.326,26.81+a*.58],[s*4.609,6.129,26.81+a*.925],.037,rope)
    bar([s*4.609,6.129,26.81+a*.925],[s*4.456,6.326,26.81+a*1.259],.037,rope)
   }
   bar([s*.29,11.58,24.27],[s*.29,15.68,24.27],.044,metal)
   cyl(s*.45,16.21,22.83,.437,.105,slate)
   cyl(s*.45,16.34,22.83,.304,.031,0x090908)
   if(load==='tanker'){
    // Fire main, standpipes and flanged discharge connections.
    bar([s*2.41,5.41,-19.4],[s*2.41,5.41,12.4],.104,red)
    for(let i=0;i<7;i++){
     const z=-19.12+i*5.12
     cyl(s*2.41,5.43,z,.172,.72,metal)
     ring(s*3.65,6.32,z,.413,red,flat)
     cyl(s*3.65,6.34,z,.12,.11,brass)
    }
    for(const z of [-2.62,-1.81,-1]){
     cyl(s*2.88,5.81,z,.224,1.53,cream)
     bar([s*2.88,6.52,z],[s*5.23,6.52,z],.227,white)
     for(const x of [3.21,4.52,5.23])cyl(s*x,6.52,z,.325,.107,x>5?red:metal,axle)
     cyl(s*3.8,6.95,z,.102,.84,slate)
     ring(s*3.8,7.37,z,.319,red,flat)
    }
    box(s*4.11,5.68,-1.82,.21,1.48,2.38,slate)
   }else if(load==='holds'){
    // Painted passageway outside the coaming, edged by a narrow safety line.
    box(5.429*s,4.865,-2.763,.912,.043,29.26,0x345950)
    box(5.104*s,4.895,-2.763,.055,.033,29.26,0xdba643)
    // Folding pairs sit on coaming rails. Alternate seams carry the hinge
    // pins. A second, lower line of dogs keeps the covers seated at sea.
    for(const z of [-14,4]){
     box(s*4.763,5.47,z,.459,.146,14.07,slate)
     box(s*4.923,5.557,z,.106,.057,14.14,metal)
     box(s*4.801,6.046,z,.092,.073,13.981,0xb5522e)
     for(let i=0;i<8;i++){
      const u=z-6.13+i*1.75
      box(s*4.72,5.396,u,.37,.82,.17,slate)
      box(s*4.89,5.72,u,.19,.21,.32,yellow)
      box(s*4.94,5.73,u,.138,.094,.097,dark)
      if(i%2===0){
       const pivot=u+.873
       bar([s*4.283,6.073,pivot],[s*4.922,6.073,pivot],.112,0x703828)
       box(s*4.763,6.048,pivot,.163,.065,.548,0x87412b)
       box(s*4.917,6.072,pivot,.117,.087,.091,metal)
      }
     }
    }
    bar([s*.31,14.52,-5.24],[s*.26,9.12,-18.94],.047,metal)
    cyl(s*.21,9.07,-18.94,.315,.19,slate,axle)
    box(s*.93,9.74,-4.16,.48,1.26,.58,dark)
   }else{
    // The stack plan duplicates the imported ISO corner stations. Do not
    // fit a second pair of tie rods to a single-height outer stack.
    const column=s<0?0:3
    for(let j=0;j<6;j++){
     const z=-18.34+6.11*j
     const levels=1+Number((j*3+column*5+1)%7!==1)+Number((j===3||j===4)&&column<3)
     for(const a of sides){
      const u=z+a*2.87
      box(s*4.93,5.03,u,.28,.37,.344,slate)
      box(s*4.95,5.18,u,.222,.08,.284,yellow)
      const heel=[s*5.126,5.14,u-a*.72]
      const shoulder=[s*4.968,5.95,u-a*.46]
      bar(heel,shoulder,.068,metal)
      bar(shoulder,[s*4.916,7.4,u],.034,metal)
      cyl(s*5.06,5.48,u-a*.614,.087,.132,brass,turn(east,.247*a))
      for(let k=0;k<levels;k++){
       const h=6.171+k*2.56
       box(s*4.87,h,u,.103,2.46,.1,slate)
       for(const b of sides){
        box(s*4.904,h+1.191*b,u,.068,.138,.215,metal)
        box(s*4.944,h+1.191*b,u,.021,.061,.089,dark)
       }
       if(k<levels-1)box(s*4.899,h+1.28,u,.096,.092,.175,yellow)
      }
     }
    }
   }
  }
  box(0,6.873,-29.97,.314,1.026,.155,white)
  box(0,5.656,30,4.083,1.02,.136,slate)
  box(0,6.185,30,4.096,.099,.201,cream)
  // Repeat the name on the flat centre section, readable from astern.
  // The letters are welded inside the flat 4.04 m portion of the transom.
  for(let i=0;i<name.length;i++)for(const path of glyph[name[i]]){
   let prev
   for(const point of path.split(' ')){
    const next=[(i-(name.length-1)*.5)*.593+(point[0]-2)*.087,5.416+point[1]*.117,30.085]
    if(prev)bar(prev,next,.051,cream,true)
    prev=next
   }
  }
  // Cap rail and safety lines around the overhanging wheelhouse.
  for(const z of [14.99,20.69]){
   for(const y of [14.32,14.69])bar([-5.71,y,z],[5.71,y,z],.034,white)
   for(let i=-2;i<=2;i++)bar([i*1.91,13.93,z],[i*1.91,14.71,z],.044,metal)
  }
  for(let i=0;i<13;i++)bar([-.29,11.79+i*.31,24.27],[.29,11.79+i*.31,24.27],.037,metal)
  // Roof access and dogged hatch.
  box(0,14.033,19.78,1.41,.21,1.72,metal)
  box(0,14.199,19.78,1.53,.131,1.81,white)
  ring(0,14.34,19.78,.26,slate,flat)
  cyl(0,14.3,19.78,.071,.23,brass)
  for(const a of sides)bar([-.18,14.34,19.78+a*.18],[.18,14.34,19.78-a*.18],.038,slate)
  // C-band dome, rotating-array pedestal and scanner at rest.
  cyl(-3.49,14.54,16,.31,1.18,metal)
  cyl(-3.49,15.17,16,.772,.46,white)
  add(sphere,-3.49,15.35,16,.77,.81,.77,cream)
  cyl(-3.49,15.09,16,.785,.093,slate)
  cyl(2.75,14.77,16,.13,1.63,white)
  box(2.75,15.68,16,.61,.4,.48,metal)
  box(2.75,15.97,16,3.51,.254,.25,white,turn(up,.28))
  beacon(0,21.42,17,red)
  beacon(0,14.87,-26,cream)
  if(load==='containers'){
   // Paired weather seals, external locking cam handles and hinges on
   // exposed door ends. Follow the same stack heights as the deck mesh.
   for(const a of sides)for(let i=0;i<4;i++){
    const x=[-3.67,-1.226,1.226,3.67][i],row=a<0?0:5
    const z=-18.34+6.11*row+a*2.986
    const levels=1+Number((row*3+i*5+1)%7!==1)
    // End-bay cross lashings from deck eyes to the lower sockets of tier 2.
    // Stagger their planes so they pass, rather than intersect, at mid-height.
    if(levels>1)for(const b of sides){
     const toe=[x-1.055*b,4.982,z+a*(.317+.079*b)]
     const head=[x+1.082*b,7.568,z+a*.112]
     const along=t=>toe.map((v,k)=>v+(head[k]-v)*t)
     box(toe[0],4.931,toe[2],.181,.211,.251,slate)
     box(head[0],head[1],z+a*.046,.163,.157,.197,metal)
     bar(toe,head,.027,0xb8bdb2)
     bar(along(.066),along(.309),.062,metal)
     bar(along(.052),along(.089),.07,slate)
     bar(along(.295),along(.332),.074,brass)
    }
    for(let j=0;j<levels;j++){
     const y=6.171+j*2.56
     box(x,y,z,.053,2.435,.036,dark)
     for(const b of sides){
      const u=x+b*.54
      box(u,y-.35,z+a*.051,.594,.091,.068,metal)
      box(u-b*.152,y-.344,z+a*.087,.166,.124,.051,slate)
      box(u+b*.227,y-.122,z+a*.028,.176,.196,.039,yellow)
      for(const t of [-.87,.076,.89])box(x+b*1.073,y+t,z+a*.008,.191,.121,.072,metal)
     }
    }
   }
  }
  if(load==='holds'){
   // Slewing crane. The rope drum and hydraulic cylinders sit above the
   // hatch covers. Hose runs follow the changing height of the parked jib.
   cyl(0,5.11,-5.24,1.24,.34,slate)
   cyl(0,8.15,-5.24,1.265,.161,slate)
   cyl(0,8.22,-5.24,1.27,.073,yellow)
   box(-1.67,8.71,-5.24,1.78,.14,2.49,slate)
   for(const side of sides){
    bar([side*.42,10.68,-5.24],[side*.21,9.161,-18.94],.039,dark)
    const a=[side*.98,8.59,-5.47],b=[side*.54,10.01,-10.86]
    const mid=a.map((v,i)=>v*.4+b[i]*.6)
    bar(a,mid,.145,0xb56916);bar(mid,b,.094,metal)
    cyl(side*.89,8.62,-5.49,.239,.298,slate,turn(aft,Math.PI/2))
    cyl(side*.31,14.5,-5.24,.272,.164,slate,turn(aft,Math.PI/2))
    bar([side*.196,8.9,-3.87],[side*.196,14.53,-5.08],.048,slate)
    box(-1.67+side*.61,9.98,-5.08,.075,1.22,.086,metal)
    box(-1.67+side*.31,9.98,-6.4,.066,1.21,.097,metal)
    box(-1.67+side*.31,9.68,-6.43,.103,.112,.086,dark)
    bar([side*.21,8.95,-18.94],[side*.21,6.74,-18.94],.034,slate)
    cyl(side*.21,6.71,-18.94,.185,.078,yellow,turn(aft,Math.PI/2))
   }
   // Access platform, folded ladder and handrail wrap the crane pedestal.
   box(.194,8.536,-5.281,2.739,.142,3.16,slate)
   for(const u of [-6.76,-5.27,-3.825]){
    bar([1.521,8.542,u],[1.521,9.577,u],.035,white)
    bar([.95,7.556,-5.24],[1.486,8.509,u],.122,metal,true)
   }
   for(const x of [-2.461,-.407])bar([x,8.72,-4.093],[x,9.561,-4.093],.037,white)
   for(const y of [8.997,9.561]){
    bar([1.521,y,-6.76],[1.521,y,-3.825],.036,white)
    bar([-2.461,y,-4.093],[-.407,y,-4.093],.036,white)
   }
   for(const side of sides){
    bar([1.508,4.834,-4.872+side*.243],[1.508,8.49,-4.872+side*.243],.046,white)
    bar([1.521,6.453,-4.872+side*.243],[.951,6.453,-4.872+side*.243],.06,metal)
    // Paired black hoist ropes return to the head through guard cheeks.
    bar([side*.279,14.45,-5.382],[side*.286,9.079,-18.94],.041,dark)
    box(side*.374,9.064,-18.844,.091,.547,.839,yellow)
    box(side*.276,6.731,-18.94,.082,.46,.54,slate)
    for(let j=0;j<5;j++){
     const t=(j+.3)/5
     const xx=side*(.58-.31*t),h=10.44-1.38*t,u=-5.24-13.7*t
     box(xx,h+.248,u,.157,.197,.153,slate)
     bar([xx,h+.281,u],[xx-side*.16,h-.25,u-.65],.057,0xe2a243)
    }
   }
   for(let i=0;i<11;i++)bar([1.517,5.081+i*.315,-5.116],[1.517,5.081+i*.315,-4.628],.031,white)
   // Service landing and ladder on the outboard face of the pedestal.
   box(-2.026,7.024,-5.18,.757,.101,2.483,slate)
   for(const z of [-6.379,-5.31,-4.009]){
    bar([-2.326,7.023,z],[-2.326,8.082,z],.041,white)
    bar([-.827,6.098,-5.18],[-2.306,7.012,z],.124,metal,true)
   }
   for(const h of [7.501,8.077])bar([-2.326,h,-6.379],[-2.326,h,-4.009],.043,white)
   for(const z of [-5.732,-5.133])bar([-1.416,4.83,z],[-1.416,8.697,z],.044,metal)
   for(let i=0;i<11;i++)bar([-1.416,5.115+i*.313,-5.732],[-1.416,5.115+i*.313,-5.133],.032,white)
   box(-2.343,9.994,-5.302,.072,1.206,1.544,glass)
   box(-2.381,9.994,-5.512,.079,1.281,.075,white)
   bar([-2.392,9.544,-5.78],[-2.392,10.497,-5.596],.032,dark)
   box(-1.67,9.96,-6.36,1.11,1.12,.063,glass)
   box(-1.67,10.57,-6.41,1.43,.123,.292,slate)
   box(-1.67,10.45,-6.49,.41,.111,.151,amber,null,1.31)
   box(1.141,9.63,-5.48,.073,1.09,1.44,slate)
   for(let i=0;i<7;i++)box(1.21,9.19+i*.138,-5.51,.137,.069,1.31,metal)
   for(let i=0;i<14;i++){
    const y=9.15+i*.348
    bar([-.21,y,-3.87-(y-8.9)*.216],[.21,y,-3.87-(y-8.9)*.216],.034,metal)
   }
   beacon(0,14.76,-5.24,red)
   box(-1.67,10.89,-5.24,1.55,.15,2.42,yellow)
   cyl(0,6.79,-18.79,.245,.39,dark)
   ring(0,6.44,-18.79,.245,yellow,null,true)
  }
  const geo=new T.BufferGeometry()
  for(const [id,data,n] of [['position',pos,3],['normal',norm,3],['color',col,3],['lens',em,1]])
   geo.setAttribute(id,new T.Float32BufferAttribute(data,n))
  geo.setIndex(idx);geo.computeBoundingSphere()
  geo.userData.library=true
  return geo
 }
 function equip(base,load,o){
  const cargo=base.getObjectByName(load)
  base.material=finish(base.material,false)
  if(cargo)cargo.material=finish(cargo.material,load==='containers')
  if(!cache.has(load))cache.set(load,build(load))
  const mesh=new T.Mesh(cache.get(load),paint)
  mesh.castShadow=mesh.receiveShadow=true
  mesh.name='Deck fittings'
  const lod=new T.LOD()
  lod.name='Ship equipment'
  lod.addLevel(mesh,0)
  lod.addLevel(new T.Object3D(),Math.max(154,o.l*2.8),.12)
  base.add(lod)
 }
 return {equip}
})()

;// Sub-metre chop, independent of the low frequency displacement used by Rust.
// A pair of directional spectra share a tile; each mode propagates according to
// gravity/capillary dispersion and wraps exactly at both tile boundaries.
window.Spectrum=(()=>{
 const T=THREE,u=water.material.uniforms
 const map=new T.WebGLRenderTarget(256,256,{minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,
  generateMipmaps:true,wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,depthBuffer:false})
 const waves=[],rates=[],tau=Math.PI*2
 let seed=987195
 const roll=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 for(let j=0;j<56;j++){
  const k=4+Math.pow(roll(),1.42)*58,r=roll()+roll()+roll()-1.5
  const x=Math.round(k*Math.cos(r*1.24)),y=Math.round(k*Math.sin(r*1.24))
  const l=Math.hypot(x,y),w=l*tau/32,f=l*tau/6.8
  const a=(.54+roll())/(2.86+Math.sqrt(l))
  waves.push(new T.Vector4(x*tau,y*tau,x/l*a,y/l*a))
  rates.push(new T.Vector4(tau*roll(),tau*roll(),Math.sqrt(9.81*w+.000073*w*w*w),Math.sqrt(9.81*f+.000073*f*f*f)))
 }
 const scene=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,2)
 const shader=new T.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,
  uniforms:{t:u.time,modes:{value:waves},phase:{value:rates}},
  vertexShader:'varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`varying vec2 p;uniform float t;uniform vec4 modes[56],phase[56];
  void main(){
   vec4 grad=vec4(0.);
   for(int i=0;i<56;i++){
     vec4 m=modes[i],w=phase[i];
     vec2 g=cos(dot(m.xy,p)+w.xy-t*w.zw);
     grad+=g.xxyy*m.zwzw;
   }
   gl_FragColor=vec4(.5)+.293*grad;
  }`})
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),shader);quad.frustumCulled=false;scene.add(quad)
 let last=-1
 const old=u.creases.value
 function draw(){
   if(lastTier!==2){u.creases.value=old;return}
   if(activeCamera!==camera&&cameraView==='map')return
   u.creases.value=map.texture
   if(last===u.time.value)return
   const prior=renderer.getRenderTarget()
   try{
    renderer.setRenderTarget(map)
    renderer.render(scene,lens)
    last=u.time.value
   }finally{renderer.setRenderTarget(prior)}
 }
 return {draw}
})()

;// Optional viewfinder. No edit to camera drag, zoom, steering, the physics clock
// or mission state. Leaving follow view restores all prompts and aids.
window.Viewfinder=(()=>{
 let on=false
 const style=document.createElement('style')
 style.textContent='body.viewfinder #hud-stack,body.viewfinder #touch,body.viewfinder #conventional-touch,body.viewfinder #map4,body.viewfinder #zoom-bar,body.viewfinder #hud-toolbar,body.viewfinder #watchLog,body.viewfinder #barge-connect,body.viewfinder #barge-control,body.viewfinder #pilotHint,body.viewfinder #message{visibility:hidden!important;pointer-events:none!important}body.viewfinder #sea{cursor:grab}body.viewfinder #sea:active{cursor:grabbing}'
 document.head.append(style)
 function available(){
  return !home.open&&(!currentStage().barge||s.barge?.connected)&&!training&&!paused&&gameStatus==='playing'&&cameraView==='follow'&&!document.querySelector('dialog[open],#quick-menu[open]')
 }
 function toggle(v){
  on=v;document.body.classList.toggle('viewfinder',v)
 }
 addEventListener('keydown',e=>{
  if(e.repeat||e.altKey||e.ctrlKey||e.metaKey)return
  if(on&&e.key==='Escape'){toggle(false);e.preventDefault();e.stopImmediatePropagation()}
  else if(e.key==='F2'&&(on||available())){e.preventDefault();toggle(!on)}
 },true)
 addEventListener('blur',()=>toggle(false))
 function update(level){
  if(!on)return false
  if(!available()||s.lastHit&&s.time-s.lastHit.time<2||level.barge&&!s.barge?.connected){toggle(false);return false}
  // The 3D world is rendered anew on every frame. Hide only navigation aids,
  // and let the usual visibility tests restore each object afterwards.
  return true
 }
 return {update,get active(){return on}}
})()

;// Shared seakeeping clock. Never advance it while the campaign is paused.
window.Ocean=(()=>{
 const u=water.material.uniforms,fields=new Float32Array(48),wake=new THREE.Vector3()
 u.gravity.value=fields
 const rolls=new WeakMap()
 let mem,time=0,previous=-1,dt=0,owner=null,menu=false,wind=0,slam=0,wet=0,lastWet=0
 let serial=0,prevBow=0,prevX=0,prevZ=0
 const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
 function height(x,z){return Pilot.core.waterline(x,z)}
 // For a moored vessel or an NPC, fit a small plane to the same signed
 // surface as the player. Limit heave and rocking on heavy, tied hulls.
 function incident(x,z){
  if(menu||Math.abs(x-s.x)>112||Math.abs(z-s.y)>112)return 0
  return Pilot.core.wake_probe(s.time,x,z)+Hydro.level(x,z)*.59
 }
 function sample(obj,w,l,h,sog,turn,tied){
  let a=rolls.get(obj)
  if(!a){
   a={heave:0,roll:0,pitch:0,state:new Float64Array(9),id:-2}
   rolls.set(obj,a)
  }
  const delta=a.id===serial-1?dt:-1
  a.id=serial
  mem.set(a.state,48)
  Pilot.core.float_hull(obj.position.x,obj.position.z,h,w,l,sog,turn,delta,+tied)
  for(let j=0;j<9;j++)a.state[j]=mem[48+j]
  const f=1-Math.exp(-Math.max(0,dt)*4.6)
  const wave=obj===player&&!menu?s.hydro:null
  let raised=0,tilt=0,heel=0
  if(wave){
   raised=wave[6];tilt=wave[7];heel=wave[8]
  }else if(!menu){
   const x=obj.position.x,z=obj.position.z
   if(Math.abs(x-s.x)<105&&Math.abs(z-s.y)<105){
    const sn=Math.sin(h),cs=Math.cos(h),b=Math.max(1,w*.37),l2=Math.max(1,l*.335)
    const left=incident(x-b*cs,z-b*sn),right=incident(x+b*cs,z+b*sn)
    const fore=incident(x+sn*l2,z-cs*l2),aft=incident(x-sn*l2,z+cs*l2)
    const compliance=(tied?.61:.84)*Math.min(1,31/Math.max(1,l))
    raised=clamp((2*incident(x,z)+left+right+fore+aft)*compliance/6,-.41,.41)
    tilt=clamp((fore-aft)*compliance/(2*l2),-.052,.052)
    heel=clamp((right-left)*compliance/(2*b),-.102,.102)
   }
  }
  const alpha=delta<0?1:f
  a.lift=(a.lift||0)*(1-alpha)+raised*alpha
  a.tilt=(a.tilt||0)*(1-alpha)+tilt*alpha
  a.heel=(a.heel||0)*(1-alpha)+heel*alpha
  obj.position.y=a.heave=mem[48]+a.lift
  a.pitch=mem[49]+a.tilt;a.roll=mem[50]+a.heel
  obj.rotation.set(a.pitch,-h,a.roll,'YXZ')
  return a
 }
 function begin(level,barge,spectatorTime){
  const core=Pilot.core
  if(!mem||!mem.length)mem=new Float64Array(core.memory.buffer,core.sea_buffer(),60)
  const now=performance.now()*.001
  time=home.open?now:(spectatorTime??(s.sea?.time||0))
  const restart=menu!==home.open||s!==owner||previous>time||time-previous>.36||Math.hypot(s.x-prevX,s.y-prevZ)>15
  dt=restart?-1:time-previous
  serial++;previous=time;menu=home.open;owner=s;prevX=s.x;prevZ=s.y
  wind=menu?.68:Math.min(2.2,s.sea?.energy||0)
  const direction=menu?34:(s.sea?.direction||0)
  core.sea_frame(time,wind,direction)
  for(let j=0;j<48;j++)fields[j]=mem[j]
  u.time.value=time;u.energy.value=wind;u.windAngle.value=direction*Math.PI/180
  if(menu)player.position.set(level.spawn.x,0,level.spawn.y)
  else player.position.set(s.x,0,s.y)
  const speed=menu?0:(s.vx-(s.current?.vx||0))*Math.sin(s.h)-(s.vy-(s.current?.vy||0))*Math.cos(s.h)
  const a=sample(player,11,28,s.h,speed,menu?0:s.w,false)
  if(barge&&bargeModel)sample(bargeModel,14,36,barge.h,0,0,!barge.connected)
  if(menu||restart){slam=wet=lastWet=prevBow=0}
  // Closest crest on the exposed bow quarter. Green water is driven by
  // immersion AND closing velocity; a stationary camera cannot trigger spray.
  let bow=-100
  for(let i=-1;i<=1;i++){
   const stem=s.vesselType==='singleAsd'?-11.6:s.vesselType==='twin'?-10.8:-10.55
   wake.set(i*1.54,0,stem).applyQuaternion(player.quaternion).add(player.position)
   const h=height(wake.x,wake.z)+.46*Hydro.level(wake.x,wake.z)-wake.y
   if(h>bow)bow=h
  }
  if(dt>0&&!menu){
   const closing=clamp((bow-prevBow)/dt,0,3)
   const factor=clamp((wind-.25)*.59+.052*Math.max(0,speed),0,1)
   const impact=clamp((bow+.022)*2.15,0,1)*clamp(.12+closing*.87+speed*.072,0,1)*factor
   slam=Math.max(impact,slam*Math.exp(-5.15*dt))
   wet=clamp(wet*Math.exp(-dt*.203)+Math.max(0,slam-.11)*dt*1.92,0,1)
   if(slam>.21)lastWet=time
  }
  prevBow=bow
  u.churn.value.set(slam,a.roll,a.pitch,a.heave)
  return a
 }
 function fleet(level){
  for(const g of world.children){
   const o=g.userData.berth
   if(!o||!g.visible)continue
   sample(g,o.w||9,o.l||26,o.h||0,0,0,true)
  }
  const others=Stages.traffic(s,level)
  for(const item of trafficModels){
   const o=others.find(v=>v.id===item.id)
   if(!o)continue
   sample(item.g,o.w,o.l,o.h,Math.hypot(o.vx||0,o.vy||0),0,false)
  }
 }
 function buoy(g,x,z){
  g.position.y=height(x,z)+incident(x,z)
  const pitch=height(x,z-.75)-height(x,z+.75)+incident(x,z-.75)-incident(x,z+.75)
  const roll=height(x+.75,z)-height(x-.75,z)+incident(x+.75,z)-incident(x-.75,z)
  g.rotation.set(Math.atan(pitch*.61),0,Math.atan(roll*.61),'YXZ')
 }
 function floatPeer(model,peer){
  model.position.set(peer.x,0,peer.y)
  const speed=(peer.vx-(s.current?.vx||0))*Math.sin(peer.h)-(peer.vy-(s.current?.vy||0))*Math.cos(peer.h)
  sample(model,peer.width,peer.length,peer.h,speed,peer.w,false)
 }
 return {begin,fleet,buoy,height,floatPeer,get time(){return time},get slam(){return slam},get wet(){return wet},get lastWet(){return lastWet},get wind(){return wind},get modes(){return fields},get motion(){return rolls.get(player)}}
})()
