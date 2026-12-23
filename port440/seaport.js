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
 let decals
 function boxPaint(){
  if(decals)return decals
  const c=document.createElement("canvas");c.width=1024;c.height=1024
  const g=c.getContext('2d')
  g.fillStyle='#fffcdf';g.textAlign='center'
  for(const [i,caption] of ['EAST   PIER','PORTLINE','TIDAL','METRO  SEA','BLUE  SOUND','SEAMARK','',''].entries()){
   g.font=(i%2?'italic ':'')+'bold 88px Arial'
   g.fillText(caption,501,i*128+99,795)
   g.font='bold 32px Arial';g.fillText('GL    '+(601+47*i),936,i*128+52,142)
   g.fillRect(910,i*128+71,64,6);g.fillRect(910,i*128+84,43,4)
   g.fillRect(34,i*128+30,18,57);g.fillRect(65,i*128+65,9,22)
  }
  const map=new T.CanvasTexture(c);map.anisotropy=4
  const cargo=new T.MeshStandardMaterial({vertexColors:true,roughness:.54,metalness:.24})
  cargo.userData.library=true;maskStructure(cargo)
  const mask=cargo.onBeforeCompile
  cargo.customProgramCacheKey=()=>'intermodal-finish'
  cargo.onBeforeCompile=(s,r)=>{
   mask(s,r)
   s.uniforms.brand={value:map}
   s.uniforms.wear={value:Baylight.paint.oxidized||Baylight.paint.quay}
   s.vertexShader='varying vec3 loadP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nloadP=position;')
   s.fragmentShader='varying vec3 loadP;uniform sampler2D brand,wear;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec3 p=loadP;
    vec3 iron=texture2D(wear,vec2(p.z+p.x*.6,p.y+p.x*.11)*.191).rgb;
    vec2 o=vec2((p.z+18.34)/6.11,(p.y-6.171)/2.56);
    vec2 panel=fract(o+.5)-.5,loc=floor(o+.5);
    float slot=mod(3.*loc.x+loc.y*5.+step(.0,p.x)*3.,8.);
    vec2 label=vec2(.5-panel.x*sign(p.x)*1.17,.5+panel.y*3.5);
    float printMask=step(max(abs(label.x-.5),abs(label.y-.5)),.498)*step(4.79,abs(p.x));
    float stencil=texture2D(brand,vec2(label.x,(label.y+7.-slot)/8.)).a*printMask;
    float edge=smoothstep(.378,.486,max(abs(panel.x),abs(panel.y)));
    float salt=smoothstep(.448,.769,iron.r+.1*edge);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.766,.748,.613),stencil*(.742-.48*salt));
    diffuseColor.rgb*=.731+.487*iron.r-.157*edge;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.175,.052,.014),salt*(.155+.36*edge));`)
  }
  return decals=cargo
 }
 function coasterPaint(col){
  if(liveries.has(col))return liveries.get(col)
  const paint=new T.MeshStandardMaterial({vertexColors:true,metalness:.214,roughness:.48})
  paint.userData.library=true;maskStructure(paint)
  const mask=paint.onBeforeCompile
  paint.customProgramCacheKey=()=>'coaster-04'
  paint.onBeforeCompile=(shader,r)=>{
   mask(shader,r)
   const w=water.material.uniforms
   Object.assign(shader.uniforms,{metalOx:{value:Baylight.paint.oxidized||Baylight.paint.quay},metalN:{value:Baylight.paint['steel-n']||Baylight.paint['apron-normal']},skyWindow:w.skyTex,dry:{value:new T.Color(col)},grain:w.grain,sunDir:w.sunDir,solarTone:w.solarTone,mood:w.waterLook})
   shader.vertexShader='varying vec3 steelP,flatN;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n steelP=position;flatN=normal;')
   shader.fragmentShader='varying vec3 steelP,flatN;uniform vec3 dry,sunDir,solarTone;uniform sampler2D grain,metalOx,metalN,skyWindow;uniform vec4 mood;\n'+shader.fragmentShader
    .replace('#include <color_fragment>',`#include <color_fragment>
     vec3 p=steelP;
     float level=p.y;
     vec2 q=vec2(dot(p,vec3(1.,.0,1.)),p.y);
     float uprights=1.-abs(flatN.y);
     float sides=uprights*smoothstep(.81,.91,level)*(1.-smoothstep(4.57,4.7,level));
     vec2 salt=texture2D(grain,vec2(q.x*.092,q.y*.008)).rg;
     vec2 small=texture2D(grain,q*.17).gb;
     vec2 wide=texture2D(grain,q*.011).rg;
     vec2 coords=vec2(p.z+.744*p.x,p.y+.049*p.z)*.145;
     vec3 stains=texture2D(metalOx,coords).rgb;
     float damp=smoothstep(.16,.82,level+salt.r*.3);
     float dirt=clamp(.89+wide.x*.135+small.x*.078,.53,1.26);
     vec3 col=diffuseColor.rgb;
     float house=smoothstep(4.89,5.17,level);
     float darkGlass=step(1.62,col.g/max(.0001,col.r))*step(1.18,col.b/max(.0001,col.g))*house*uprights;
     float windowPane=darkGlass*step(.13,abs(p.x)+abs(p.z));
     float warmLight=step(.48,col.r)*step(2.,col.g/max(.002,col.b))*step(.16,col.b)*step(5.,level);
     col=mix(col,dry*(.42+col.b*4.7),sides*.68);
     col*=1.+.23*house;
     col*=mix(.76,1.,damp)*dirt;
     float plates=.5-abs(fract(q.x*.144+.46*floor(q.y*.74))-.5);
     float seam=(1.-smoothstep(.001,.006+fwidth(plates),plates))*.24;
     float gap=.5-abs(fract(level*.74)-.5);
     seam+=.23*(1.-smoothstep(.001,.016+fwidth(gap),gap));
     float rivets=1.-smoothstep(.035,.062+fwidth(q.x),length(vec2(plates*7.,abs(fract(level*3.73)-.5)*.31)));
     float rust=smoothstep(.47,.88,salt.x*.66+small.y*.26+wide.y*.31)*(.5+.5*max(.0,(level-2.)*.31));
     col*=1.-sides*clamp(seam-.27*rivets,.0,.7);
     col=mix(col,vec3(.185,.043,.013),clamp(rust*sides*.39,0.,1.));
     col*=clamp(.593+.81*stains.r,.62,1.25);
     float etched=smoothstep(.528,.82,stains.r+.197*rust);
     col=mix(col,vec3(.25,.063,.011),clamp((.09+rust*.23)*etched,.0,.24)*uprights);
     float band=abs(fract((level-4.85)*.451)-.5)*2.;
     col*=1.-.235*smoothstep(.5,1.,band)*house*uprights;
     diffuseColor.rgb=col;`)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     roughnessFactor=clamp(.6+.11*(wide.y-.5)+.04*(small.y-.5),.31,.88);
     roughnessFactor=mix(roughnessFactor,.185,max(windowPane,.65*(1.-damp)));`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
     vec3 oxide=texture2D(metalN,coords).rgb-.5;
     normal=normalize(normal+mat3(viewMatrix)*vec3(oxide.r,.46*oxide.g,.54*oxide.r)*.173*(1.-windowPane));`)
    .replace('#include <opaque_fragment>',`
     vec3 eye=normalize(vViewPosition);
     vec3 refl=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
     float f=pow(1.-clamp(dot(eye,normal),0.,1.),3.);
     float sunDot=max(0.,dot(refl,sunDir));
     vec3 glassColor=mix(vec3(.017,.078,.148),vec3(.25,.536,.716),smoothstep(-.11,.42,refl.y));
     glassColor+=solarTone*(.57*pow(sunDot,15.)+1.8*pow(sunDot,244.));
     outgoingLight+=.19*f*glassColor*(.38+.6*sides);
     outgoingLight=mix(outgoingLight,glassColor*(.34+.88*f)+solarTone*(.015+.043*mood.y)*(.88+.12*wide.r),.91*windowPane);
     if(windowPane>.15){
      vec2 uvW=vec2(.618+(atan(refl.x,-refl.z)-atan(sunDir.x,-sunDir.z))*.159155,.511+abs(refl.y)*.388);
      vec3 seen=texture2D(skyWindow,uvW).rgb;
      float day=smoothstep(.033,.115,sunDir.y);
      float curtain=step(.7,fract(sin(floor(q.x*.85)+floor(level*.44)*9.41)*229.473));
      outgoingLight=mix(outgoingLight,vec3(.016,.031,.036)+seen*seen*(.12+.68*f)*vec3(.54,.77,.93)*day,.826);
      outgoingLight+=solarTone*(.027+.42*(1.-day))*curtain;
     }
     outgoingLight+=solarTone*warmLight*(.58+.33*mood.y);
     #include <opaque_fragment>`)
  }
  liveries.set(col,paint)
  return paint
 }
 function moorings(l){
  const bollards=[]
  for(const [x,z,u,v] of l.shorelines){
   const d=Math.hypot(u-x,v-z)
   if(d<12)continue
   const c=(u-x)/d,sn=(v-z)/d,m=(u+x)*.5,n=(v+z)*.5
   if(m<=l.bounds.minX+.1||m>=l.bounds.maxX-.1||n<=l.bounds.minY+.1||n>=l.bounds.maxY-.1)continue
   const land=HarborGeometry.containsLand(l,m-2*sn,n+2*c)?1:-1
   for(let a=4;a<d-2;a+=10)bollards.push([x+c*a-sn*1.55*land,z+sn*a+c*1.55*land])
  }
  const rope=new T.MeshStandardMaterial({color:0xb8986d,roughness:.87})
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
    if(load==='containers')cargo.material=boxPaint()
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
    const mid=start.clone().lerp(end,.46);mid.y-=best*.069
    const line=new T.Mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(start,mid,end),8,.046,5,false),rope)
    ship.add(line)
   }
  }
 }
 function equipment(l,q,district,paths){
  if(l.barge){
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
  if(q===2)moorings(l)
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
    buoy.position.y=Physics.Sea.height(x,z,s.sea)
    buoy.rotation.z=.054*Math.sin(1.21*t+2*i)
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
    const x=track[j],z=track[j+1],h=Physics.Sea.height(x,z,s.sea,false)+.066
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
 function adaptive(now,q){
  const dt=now-previousStamp;previousStamp=now
  if(!paused&&dt>0&&dt<160&&!TugModel.waiting()&&gameStatus==='playing'){
   frames++;throttle+=dt
   if(frames>=75){
    const ms=throttle/frames
    if(ms>28)scale=Math.max(.7,scale-.1)
    if(ms<18)scale=Math.min(1,scale+.05)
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
 async function panorama(){
  let photo
  try{
   if(typeof createImageBitmap!=='function')throw Error('bitmap')
   const res=await fetch('material/sunrise.jpg',{cache:'force-cache'})
   if(!res.ok)throw Error('sky')
   const width=TugModel.quality()<1?2048:4096
   const bitmap=await createImageBitmap(await res.blob(),{resizeWidth:width,resizeHeight:width/2,resizeQuality:'high',imageOrientation:'flipY'})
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
 let weatherSky=null,season=1,desired=1,progress=false,primary=1,mapsLoaded=false
 function changeSky(mode){
  if(!ready)return
  if(!weatherSky){weatherSky=u.skyTex.value;primary=profile.x}
  desired=mode
  if(mode===season||progress)return
  if(mode===1){
   const old=u.skyTex.value
   u.skyTex.value=weatherSky;profile.x=primary;season=1
   old.dispose();old.image?.close?.();return
  }
  progress=true
  const path=mode===2?'open-sky':'west'
  fetch('material/'+path+'.jpg',{cache:'force-cache'}).then(r=>r.blob()).then(b=>createImageBitmap(b,{resizeWidth:4096,resizeHeight:2048,resizeQuality:'high',imageOrientation:'flipY'})).then(image=>{
   if(mode!==desired){image.close();return}
   const old=u.skyTex.value,tex=new T.Texture(image)
   tex.flipY=false;tex.wrapS=T.RepeatWrapping;tex.needsUpdate=true
   profile.x=season=mode;u.skyTex.value=tex
   if(old!==weatherSky){old.dispose();old.image?.close?.()}
  }).catch(()=>{season=mode}).finally(()=>{progress=false})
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
 // Two curtains of ballistic bow spray. Animate from the simulation clock,
 // so a paused scene, a replayed checkpoint and reverse motion all stay in sync.
 const mist=(()=>{
  let seed=137
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const g=new T.BufferGeometry(),n=2360
  const start=new Float32Array(n*3),path=new Float32Array(n*4)
  for(let i=0;i<n;i++){
   start.set([i%2?1:-1,rand(),rand()],i*3)
   path.set([rand(),rand(),rand(),rand()],i*4)
  }
  g.setAttribute('position',new T.BufferAttribute(start,3));g.setAttribute('path',new T.BufferAttribute(path,4))
  const shader=new T.ShaderMaterial({
   transparent:true,depthWrite:false,depthTest:true,
   uniforms:{mood:u.waterLook,t:{value:0},height:{value:0},turn:{value:0},sun:u.sunDir},
   vertexShader:`
    attribute vec4 path;
    uniform float t,height,turn;
    uniform vec4 mood;
    uniform vec3 sun;
    varying float power;varying vec3 tint;varying float airy;
    void main(){
     float speed=abs(mood.z),dir=sign(mood.z);
     float rough=smoothstep(.72,5.3,speed);
     float beam=position.x,off=path.x;
     float v=(1.85+3.12*path.y*path.y)*sqrt(max(.03,rough));
     float duration=2.*v/9.81;
     float life=fract(t/duration+position.z);
     float age=duration*life;
     float rise=max(.0,v*age-4.905*age*age);
     float trail=(-11.75+off*6.11+age*speed*(.81+path.z*.25))*dir;
     float width=(3.41+off*1.67+.31*position.y)+(1.56+2.41*path.w)*age*rough;
     vec3 p=vec3(beam*width-turn*age*5.8,.035+rise,trail);
     vec4 eye=modelViewMatrix*vec4(p,1.);
     airy=step(.74,path.z);
     power=rough*smoothstep(0.,.21,life)*(1.-smoothstep(.46,1.,life))*(.53+.39*path.w);
     power*=mix(.84,.147,airy);
     float grain=(.038+.129*position.y+.51*airy)*(.67+.53*life);
     gl_PointSize=clamp(height*grain/max(.1,-eye.z),1.1,19.);
     tint=mix(vec3(.58,.83,.89),vec3(1.,.998,.916),.41+path.w*.55);
     tint+=vec3(.169,.111,.023)*mood.y*max(.0,dot(sun,normalize((modelMatrix*vec4(beam,.6,dir,0.)).xyz)));
     gl_Position=projectionMatrix*eye;
    }`,
   fragmentShader:`
    varying float airy,power;varying vec3 tint;
    void main(){
     vec2 v=2.*gl_PointCoord-1.;
     float a=1.-smoothstep(.016,.98,dot(v,v));
     gl_FragColor=vec4(tint,power*a*mix(1.,a,airy));
    }`
  })
  const points=new T.Points(g,shader)
  points.name='Bow wave';points.renderOrder=2;points.frustumCulled=false;scene.add(points)
  return (atHome)=>{
   points.visible=!atHome&&lastTier>0&&activeCamera===camera&&Math.abs(profile.z)>.8
   if(!points.visible)return
   g.setDrawRange(0,lastTier===2?n:Math.floor(n*.45))
   points.position.copy(player.position);points.rotation.y=-s.h
   shader.uniforms.t.value=s.time;shader.uniforms.turn.value=s.w
   shader.uniforms.height.value=renderer.domElement.height
  }
 })()
 function setup(l){
  level=l;lamps.length=0;signals.length=0
  kit=new T.Group();kit.name='Port lights';world.add(kit)
  // Detail is independent of obstacle geometry and collision radii.
  if(l.harbor&&l.bounds)district(l,kit)
 }
 function district(l,kit){
 const quality=lastTier
 const {minX,maxX,minY,maxY}=l.bounds
 const x0=(minX+maxX)*.5,z0=(minY+maxY)*.5
 const radius=Math.hypot(maxX-minX,maxY-minY)*.5
 let seed=15013+Math.imul(l.stageNo||1,7343)
 const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
 const angle=Math.PI*2
 const uniforms={sunDir:u.sunDir,waterLook:u.waterLook}
 // Three real ridge belts rise outside the chart. Their surfaces carry correlated
 // rock strata and a low, uneven tree line. Generate once, never in the render loop.
 const pos=[],alt=[],indices=[]
 const segments=[280,612,1620][quality],rings=[5,10,15][quality]
 const east=Math.sin(l.spawn.h),south=-Math.cos(l.spawn.h)
 for(let belt=0;belt<3;belt++){
  const base=pos.length/3
  const freq=[3,5,9,13,22,36,62,103,178,297,421].map(n=>[n,rand()*angle,rand()-.5])
  const start=radius+125+belt*455
  for(let i=0;i<=segments;i++){
   const a=angle*(i%segments)/segments,si=Math.sin(a),co=Math.cos(a)
   const d0=start+Math.sin(a*6.0)*59+Math.sin(a*12+1.2)*22
   const wave=freq.map(([n,k])=>Math.cos(a*n+k))
   const high=wave.reduce((h,y,k)=>h+y*.034*(.672**k),.068+.031*belt)
   // A folded, wind-eroded face reads differently on each side of the bay.
   const fold=a+.026*wave[1]+.004*wave[4]
   const teeth=.039*wave[6]+.023*wave[7]+.011*wave[9]+.007*wave[10]+.008*Math.sin(677*a+wave[3])
   const bight=1-.27*(Math.max(0,si*east+co*south)**12)
   for(let j=0;j<=rings;j++){
    const r=j/rings,d=d0+r*500
    const ridge=freq.reduce((h,[n,k,v],m)=>h+Math.abs(Math.sin(n*a+k+v*r*11))*.55*.701**m,0)
    const t=Math.max(0,1-Math.abs(2*r-1+.212*wave[0]+wave[2]*.13))
    const crest=d*Math.max(.031,high)*bight
    const gullies=Math.abs(Math.sin(fold*40.+r*1.56+wave[3]+wave[6]*.47))
    const erosion=.106*gullies+.043*Math.abs(Math.sin(167*fold+r*4.3+wave[5]))
    const elevation=-15+(crest*(.532+.27*ridge+teeth-erosion)+13*wave[1])*(t**1.08)+2.2*wave[7]
    pos.push(x0+si*d,elevation,z0+co*d)
    alt.push(belt,t)
    const p=base+i*(rings+1)+j
    if(j<rings&&i<segments)indices.push(p,p+1,p+rings+1,p+1,p+rings+2,p+rings+1)
   }
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setAttribute('alt',new T.Float32BufferAttribute(alt,2));geo.setIndex(indices);geo.computeVertexNormals()
 const ridgeMat=new T.ShaderMaterial({
  uniforms:{...uniforms,rock:{value:paint.quarry||paint.quay},wood:{value:paint.apron},quarryN:{value:paint['quarry-n']||paint['apron-normal']},stoneH:{value:paint['quarry-h']||paint.quay}},side:T.DoubleSide,
  vertexShader:`attribute vec2 alt;varying vec2 attrs;varying vec3 p,n;
    void main(){attrs=alt;p=position;n=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 p,n;varying vec2 attrs;
   uniform vec3 sunDir;uniform vec4 waterLook;uniform sampler2D rock,wood,quarryN,stoneH;
   void main(){
    vec3 ray=p-cameraPosition;
    float dist=length(ray),elev=p.y;
    vec3 normal=normalize(n)*(n.y<0.?-1.:1.);
    float sunward=max(0.,dot(normalize(ray),sunDir));
    float key=pow(sunward,7.)*waterLook.y;
    vec2 q=p.xz+vec2(.57,.17)*p.y;
    vec2 rockUV=q/156.;
    vec3 granite=texture2D(rock,rockUV).rgb;
    float quartz=granite.r;
    float vein=texture2D(stoneH,rockUV).r;
    vec3 crack=texture2D(quarryN,rockUV).rbg-.5;
    vec3 facet=normalize(cross(dFdx(p),dFdy(p)));
    normal=normalize(normal+.51*facet*sign(facet.y)+crack*1.46);
    float grove=texture2D(wood,q*.068+quartz*.035).g;
    float strata=texture2D(wood,vec2(q.x+q.y,elev+q.y*.31)*vec2(.013,.024)).g;
    float crest=smoothstep(98.,238.,elev+44.*(quartz-.4)+strata*44.);
    float crag=smoothstep(.35,.92,1.-abs(normal.y)+quartz*.41);
    float day=clamp(.045+dot(normal,sunDir),.0,.96);
    vec3 land=mix(vec3(.059,.161,.16),vec3(.255,.279,.25),crag);
    land*=vec3(.33,.37,.67)+granite*1.232;
    land+=vec3(.153,.132,.112)*strata+vec3(.13,.15,.095)*(grove-.46);
    land*=.49+quartz*.63+vec3(1.,.92,.73)*day*1.25;
    land+=vec3(.13,.132,.138)*crest;
    vec3 haze=mix(vec3(.594,.758,.895),vec3(1.,.675,.405),.82*key);
    float mist=1.-exp(-max(0.,dist-220.)*.000368);
    land*=.44+1.09*vein;
    land+=vec3(.21,.18,.163)*pow(max(0.,dot(normal,sunDir)),3.)*crag;
    land*=1.-.215*pow(1.-max(0.,normal.y),2.);
    mist+=.31*exp(-max(0.,elev)*.026);
    vec3 outc=mix(land,haze,min(.907,mist))+(key*vec3(.067,.017,.01));
    float dusk=1.-smoothstep(.034,.086,sunDir.y);
    vec3 dark=vec3(.041,.093,.174)+.13*land+.052*attrs.x+key*vec3(.073,.015,.016);
    gl_FragColor=vec4(mix(outc,dark,dusk),1.);
   }`
 })
 const slopes=new T.Mesh(geo,ridgeMat)
 kit.add(slopes)
 // Batched facade surfaces carry actual width and floor count for window shading.
 const vertices=[],coords=[],spec=[]
 function face(a,b,c,d,w,h,tag,light){
  for(const i of [0,1,2,2,3,0]){
   vertices.push(...[a,b,c,d][i]);coords.push(i===1||i===2?w:0,i>=2?h:0)
   spec.push(tag,light)
  }
 }
 function block(x,z,w,d,y,h,tag){
  const a=[x-w*.5,y,z-d*.5],b=[x+w*.5,y,z-d*.5],c=[x+w*.5,y,z+d*.5],e=[x-w*.5,y,z+d*.5]
  const rise=([x,y,z])=>[x,y+h,z]
  const A=rise(a),B=rise(b),C=rise(c),E=rise(e)
  face(a,b,B,A,w,h,tag,.37);face(b,c,C,B,d,h,tag,.11);face(c,e,E,C,w,h,tag,.05);face(e,a,A,E,d,h,tag,.51)
  face(A,B,C,E,w,d,-1,.87)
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
 const count=[86,227,392][quality]
 for(let i=0;i<count;i++){
  const a=angle*i/count,dirX=Math.sin(a),dirZ=Math.cos(a)
  const limit=Math.min((maxX-minX)*.5/Math.abs(dirX),(maxY-minY)*.5/Math.abs(dirZ))
  const r=limit+80+Math.pow(rand(),1.1)*230,x=x0+dirX*r,z=z0+dirZ*r
  const height=Math.pow((1+Math.cos(5*a+1.07)*.6+Math.sin(13*a)*.4)/2,2.2)
  const w=10+rand()*22,d=12+rand()*19
  const along=Math.abs(-south*(x-x0)+east*(z-z0)-roadOffset)
  const axial=east*(x-x0)+south*(z-z0)
  if(crossing&&axial>roadDepth-20&&axial<roadDepth+21)continue
  const factor=crossing&&axial>back-60&&along<bridgeSpan*1.86?.25:1
  const h=(7+rand()*15+(.18+.82*rand())*height*84)*factor
  const tag=rand()*81
  block(x,z,w,d,-9,h+9,tag)
  if(h>27)block(x,z,w*.66,d*.72,h,h>58?7.2:3.52,-1)
  if(h>54&&rand()>.4)block(x,z,.73,.73,h+7,8+rand()*23,-1)
 }
 const shell=new T.BufferGeometry()
 shell.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 shell.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
 shell.setAttribute('spec',new T.Float32BufferAttribute(spec,2))
 const skyline=new T.Mesh(shell,new T.ShaderMaterial({
  side:T.DoubleSide,uniforms:{...uniforms,road:{value:new T.Vector3(-south,east,2*bridgeSpan+7*58)}},
  vertexShader:`attribute vec2 spec;varying vec2 style,m;varying vec3 ray;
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
    style=spec;m=uv;ray=pos-cameraPosition;
    gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
   }`,
  fragmentShader:`varying vec2 style,m;varying vec3 ray;uniform vec3 sunDir;uniform vec4 waterLook;
   float hash(vec2 q){return fract(52.982*fract(dot(q,vec2(.06711,.00584))));}
   void main(){
    vec2 t=m/vec2(1.67+fract(style.x)*.93,3.2);
    vec2 room=floor(t);
    float random=hash(room+style.x);
    float window=step(.35,fract(t.x))*step(.41,fract(t.y))*step(.0,style.x);
    float light=pow(max(0.,dot(normalize(ray),sunDir)),7.)*waterLook.y;
    float haze=clamp((length(ray)-90.)*.00079,.075,.72);
    vec3 fog=mix(vec3(.525,.664,.775),vec3(.93,.646,.48),light);
    vec3 base=mix(vec3(.125,.208,.29),vec3(.61,.58,.549),style.y+.175*fract(style.x));
    vec3 glass=mix(vec3(.053,.144,.21),vec3(.42,.565,.64),style.y+random*.28);
    if(random>.94)glass=mix(glass,vec3(1.,.68,.33),waterLook.y*.92);
    float louver=1.-smoothstep(.005,.06+fwidth(t.y),abs(fract(t.y)-.09));
    float dim=step(0.,style.x);
    float edge=step(.84,fract(t.x*.208))*dim;
    base*=.92+.215*hash(vec2(floor(t.x*.25),style.x))-.26*louver*dim-.11*edge;
    glass+=.092*step(.63,fract(t.y*2.))*window;
    vec3 c=mix(base,glass,window*.83)+vec3(.21,.121,.053)*light*style.y;
    float dusk=1.-smoothstep(.034,.086,sunDir.y);
    if(style.x<0.){c*=vec3(.64,.6,.58);haze*=.565;}
    vec3 night=mix(c*vec3(.26,.304,.389),vec3(.059,.152,.286),haze*.74);
    float lit=step(.615,random)*step(.14,hash(vec2(floor(t.x*.25),style.x)));
    vec3 yellow=mix(vec3(1.,.735,.376),vec3(.65,.898,1.),step(.846,random));
    night+=window*lit*yellow*(.58-.31*haze+.34*hash(room.yx));
    night+=vec3(.116,.066,.049)*light;
    if(style.x<=-8.){
     float part=mod(-style.x,4.);
     float paint=fract(floor(-style.x*.25)*.613);
     vec3 body=paint>.84?vec3(.67,.229,.14):vec3(.174,.254,.304)+paint*.74;
     if(part>.5)body=vec3(.098,.182,.245);
     c=body*style.y;night=c*.32;
     if(part>1.5)night+=part<2.5?vec3(1.3,1.06,.84):vec3(1.,.086,.02);
    }
    gl_FragColor=vec4(mix(mix(c,fog,haze+.082*light),night,dusk),1.);
   }`
 }))
 kit.add(skyline)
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
 canvas.width=512;canvas.height=128
 const g=canvas.getContext('2d')
 g.fillStyle='#fff5db';g.font='bold 118px Arial, sans-serif';g.textAlign='center'
 g.fillText('TM 01',300,106,391)
 g.strokeStyle='#ffc654';g.lineWidth=13
 for(let j=0;j<3;j++){
  g.beginPath();g.moveTo(10+24*j,103);g.lineTo(31+24*j,25);g.stroke()
 }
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
   normal.push(p.x,p.y,p.z);lit.push(glow)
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
  bake(tube,0,0,0,1,1,1,col);tube.dispose()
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
 // Insulated all-round masthead light above the scanner's sweep.
 post(0,mast-.62,z,.073,1.88,steel)
 post(0,mast+.35,z,.129,.096,rubber)
 post(0,mast+.508,z,.099,.23,0xffedd0,1.95)
 post(0,mast+.63,z,.113,.045,steel)
 lights.push([0,mast+.515,z,2.24,1,.93,.78,0])
 boxGeom.dispose();shaft.dispose()
 const g=new T.BufferGeometry()
 for(const [attr,array,stride] of [['position',pos,3],['color',rgb,3],['normal',normal,3],['lampPower',lit,1]])g.setAttribute(attr,new T.Float32BufferAttribute(array,stride))
 g.setIndex(index)
 const m=new T.MeshStandardMaterial({vertexColors:true,metalness:.36,roughness:.445,envMapIntensity:.55})
 m.customProgramCacheKey=()=>'tug-rig-v1'
 m.onBeforeCompile=shader=>{
  shader.uniforms.waterLook=u.waterLook
  shader.vertexShader='attribute float lampPower;varying float lensPower;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n lensPower=lampPower;')
  shader.fragmentShader='varying float lensPower; uniform vec4 waterLook;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   outgoingLight+=lensPower*diffuseColor.rgb*(.2+.8*waterLook.y);
   #include <opaque_fragment>`)
 }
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
  twin:[3.17,4.08,8.39,13.72,.12,1.14,5.34,6.26,-5.36,-.27],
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
 mat.customProgramCacheKey=()=>'harbour-paint-12-'+(full?'lit':'basic')
 mat.onBeforeCompile=(sh,r)=>{
  base(sh,r)
  for(const k of ['sunDir','solarTone','waterLook','skyTex'])sh.uniforms[k]=u[k]
  sh.uniforms.marking={value:stamp}
  sh.uniforms.patina={value:paint.oxidized||paint.quay}
  sh.uniforms.ferrous={value:paint['steel-n']||paint['apron-normal']}
  sh.uniforms.gritMap={value:paint['steel-r']||paint.apron}
  sh.uniforms.plating={value:steelSwatch()}
  sh.uniforms.dimensions={value:new T.Vector4(h.scale.x,h.position.y,h.position.z,id==='asd'?1:0)}
  sh.uniforms.rangeGlass={value:new T.Vector4(low,high,fore,aft)}
  sh.vertexShader='varying vec3 deckSpace; varying float outerSide;uniform vec4 dimensions;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   outerSide=-normal.z;
   deckSpace=vec3(-position.z,position.y,position.x)*dimensions.x+vec3(0.,dimensions.yz);`)
  sh.fragmentShader=skyCode+'\n'+(full?'#define RIG_GLASS\n':'')+`
  varying vec3 deckSpace;
  varying float outerSide;
  uniform vec4 dimensions,rangeGlass;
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
    vec3 navy=vec3(.008,.067,.113)*(.31+lightness*1.54);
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
    // Small brand on the forward shoulder, clear of the towing eyes.
    vec2 bowUv=vec2(.5-(deckP.z+10.24)*side/1.47,.5+(h-3.579)/.335);
    vec2 aftUv=vec2(.5+deckP.x/2.1,.5+(h-2.571)/.464);
    vec2 uvLogo=deckP.z>12.74?aftUv:bowUv;
    vec4 decal=texture2D(marking,uvLogo);
    float stamp=decal.a*step(max(abs(uvLogo.x-.5),abs(uvLogo.y-.5)),.5)
         *dimensions.w*(deckP.z>12.74?1.:smoothstep(2.0,2.22,width)*smoothstep(-.22,.12,outerSide*side));
    diffuseColor.rgb=mix(diffuseColor.rgb,decal.rgb*.97,stamp);
    // Recesses under the wheelhouse and cap rail, backed by a dark rubber rubbing strake.
    float crevice=1.-.33*exp(-abs(h-capLevel+.24)*4.8)*hull;
    crevice*=1.-.25*dryBand(h,rangeGlass.x-.44,rangeGlass.x,.21)*(1.-smoothstep(2.7,3.2,width));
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
    roughnessFactor=mix(roughnessFactor,.147,windows);`)
  .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    #ifdef RIG_GLASS
     vec3 flakes=texture2D(ferrous,oxUV).rgb-.5;
     vec3 scratch=vec3(flakes.r,flakes.g*2.2,flakes.r*.36);
     normal=normalize(normal+mat3(viewMatrix)*scratch*(.057+.042*hull)*(1.-windows));
     roughnessFactor=clamp(roughnessFactor+gritBias*.64,.119,.91);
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
     float lightBar=exp(-abs(h-rangeGlass.y+.097)*16.);
     float interior=smoothstep(rangeGlass.x-.08,rangeGlass.y,h);
     vec3 cabin=vec3(.888,.338,.072)*(.019+.092*waterLook.y+.37*night)
         *(.12+.72*interior+lightBar*1.85);
     vec3 lens=glassView*vec3(.44,.71,.84)*(.429+.891*grazing)+cabin;
     outgoingLight=mix(outgoingLight,lens,.904*windows);
    }
    outgoingLight+=mirrored*(.036+.242*grazing)*(.14+.86*lightPaint);
    outgoingLight+=solarTone*highlight*(.23+.45*water)*(1.-.86*rubber)*(1.-.85*night);
    outgoingLight+=vec3(.008,.032,.047)*(.19+.81*lightPaint)*max(.0,1.-.15*h)*smoothstep(0.,.69,h);
    outgoingLight+=decal.rgb*stamp*.124;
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
  const alt=atHome?.132:[.108,.273,.196,.384,.118,.018][ph]
  const a=atHome?2.086:-(l.spawn?.h||0)+[.333,-.364,.408,-.315,.451,-.429][ph]
  warm=atHome?.92:[1,.38,.75,.085,1,.96][ph]
  solar.set(-Math.sin(a),alt,-Math.cos(a)).normalize()
  tone.set(1.,.918-.275*warm,.83-.528*warm)
  // Resolve headway through the water. Aft motion reverses the pressure wave.
  profile.y=warm;profile.w=performance.now()*.001
  profile.z=atHome?0:(s.vx-(s.current?.vx||0))*Math.sin(s.h)-(s.vy-(s.current?.vy||0))*Math.cos(s.h)
  scene.background.setHex(cameraView==='bridge'?0x142e3a:0xadc7d0)
  u.time.value=atHome?profile.w*.72:s.sea?.time||0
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




;// Main view only. The reflection, bridge mirror and chart have independent viewports.
window.MarineLens=(()=>{
 const T=THREE,W=water.material.uniforms
 const scene2=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,.1,4)
 ortho.position.z=2
 const size=new T.Vector2(),logical=new T.Vector2(),vp=new T.Vector4(),sunPos=new T.Vector3()
 const un={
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
 const finish=shader(`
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
 // Keep original materials, cutaway and shadows. A metre-scale projected
 // finish also covers the instanced, independently loaded warehouse shells.
 function coatSteel(m,steel=false){
  if(!m?.isMeshStandardMaterial||m.userData.rolledSteel)return
  m.userData.rolledSteel=true
  const mask=m.onBeforeCompile
  const high=tier===2
  m.customProgramCacheKey=()=>steel?'yard-steel-v2':high?'yard-coating-v2':'yard-coating-medium'
  m.onBeforeCompile=(sh,r)=>{
   mask.call(m,sh,r)
   sh.uniforms.yardNoise=waterU.grain
   if(steel)sh.fragmentShader='#define YARD_GIRDER 1\n'+sh.fragmentShader
   if(high)sh.fragmentShader='#define YARD_PATINA 1\n'+sh.fragmentShader
   sh.vertexShader='varying vec3 yardP;\n'+sh.vertexShader.replace('#include <begin_vertex>',[
    '#include <begin_vertex>',
    'vec4 yp=vec4(position,1.);',
    '#ifdef USE_INSTANCING',
    'yp=instanceMatrix*yp;',
    '#endif',
    'yardP=(modelMatrix*yp).xyz;'
   ].join('\n'))
   sh.fragmentShader='varying vec3 yardP;uniform sampler2D yardNoise;\n'+sh.fragmentShader
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     float above=yardP.y-2.86;
     vec2 cladding=vec2(yardP.x+yardP.z,above);
     vec3 grit=texture2D(yardNoise,cladding*.054).rgb;
     vec3 runoff=texture2D(yardNoise,cladding*vec2(.19,.005)).rgb;
     float wall=smoothstep(.1,1.25,above);
     float wet=1.-smoothstep(-.48,1.35,above+.35*runoff.g);
     float uRib=cladding.x*2.64;
     float ribs=(1.-smoothstep(.12,.24,abs(fract(uRib)-.5)))*(1.-smoothstep(.2,.7,fwidth(uRib)));
     float panel=abs(fract((cladding.x+.82)*.281)-.5);
     float panelJoin=1.-smoothstep(.0,.011+fwidth(cladding.x)*.24,panel);
     float salt=smoothstep(.57,.86,grit.r*.45+runoff.g*.55);
     // Painted crane girders have welded flanges rather than sheet ribs.
     #ifdef YARD_GIRDER
      float coat=1.;
     #else
      float coat=smoothstep(1.33,2.3,diffuseColor.r/max(.015,diffuseColor.g));
     #endif
     diffuseColor.rgb*=clamp(.64+grit.g*.34+runoff.b*.21-wall*(1.-coat)*(.27*ribs+.23*panelJoin),.38,1.22);
     #ifdef YARD_PATINA
     if(coat>.05){
      vec2 p=vec2(yardP.x+.726*yardP.z,above+.18*yardP.z);
      vec2 flake=texture2D(yardNoise,p*.182).rg;
      float fade=smoothstep(.06,.46,above)*(1.-smoothstep(58.,140.,length(vViewPosition)));
      float edge=smoothstep(.51,.89,flake.x*.46+grit.r*.25+runoff.b*.39);
      float corrosion=smoothstep(.43,.62,runoff.g*.49+grit.g*.3+flake.y*.26);
      float topcoat=.97+.38*(grit.b-.5)+.26*(runoff.r-.5)+.18*(flake.y-.5);
      vec3 substrate=mix(vec3(.10,.039,.018),vec3(.28,.24,.167),edge);
      diffuseColor.rgb=mix(diffuseColor.rgb*clamp(topcoat,.48,1.36),substrate,corrosion*(.15+.53*edge)*fade*coat);
      roughnessFactor=clamp(.63+fade*(.18*corrosion-.096*flake.r),.54,.88);
     }
     #endif
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.15,.064,.023),salt*.25*wall);
     diffuseColor.rgb*=1.-wet*.41;
     roughnessFactor=clamp(roughnessFactor-.08*grit.b-.21*wet,.32,.93);`)
  }
  m.needsUpdate=true
 }
 function finishHarbor(){
  if(!harbor||batches===harbor.children.length)return
  batches=harbor.children.length
  for(const m of harbor.children)coatSteel(m.material)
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
      box(x,.169,0,2.07,.254,2.34,0x836443)
      if((stations+k)%2){
       const h=1.02+r()*.83
       box(x,.31+h*.5,0,1.85,h,2.06,k===0?0x2c565e:0x886840)
       for(const side of [-1,1])box(x+.69*side,.36+h*.5,0,.122,h+.04,2.1,0x473523)
       box(x,.36+h,0,1.95,.099,2.13,0xb59262)
      }else{
       beam(x-.72,1.16,0,x+.72,1.16,0,1.42,ink)
       for(const d of [-1,1]){
        beam(x+d*.69,1.16,0,x+d*.84,1.16,0,1.91,k?safety:rust)
        beam(x+d*.84,1.16,0,x+d*.93,1.16,0,.47,ink)
       }
      }
     }
    }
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
  if(q===2)coatSteel(painted?.material,true)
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
   // Double crane tender, stern service lockers, cargo cradles and flaked line.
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
    // Rigid helideck rim and edge lights tied to its overhanging structure.
    rod([10.484,4.297,s*2.51],[13.45,7.652,s*2.68],.1,iron)
    rod([5.49,11.412,0],[6.179,7.83,3.23*s],.034,iron)
   }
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
  m.customProgramCacheKey=()=>tag+'-inshore-02'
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
       float plates=step(height,.78)*smoothstep(.4,.49,height)*step(abs(hullP.z),4.129);
       float seam=step(.977,fract(hullP.x*.521))+step(.982,fract(hullP.z*.67));
       basecoat*=1.-plates*(.53+.117*seam);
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
 paint.customProgramCacheKey=()=>'coaster-fittings-01'
 paint.onBeforeCompile=(shader,renderer)=>{
  mask(shader,renderer)
  shader.uniforms.freightTone=water.material.uniforms.waterLook
  shader.vertexShader='attribute float lens; varying float lampPower;\n'+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\nlampPower=lens;')
  shader.fragmentShader='varying float lampPower; uniform vec4 freightTone;\n'+shader.fragmentShader
   .replace('#include <opaque_fragment>','outgoingLight+=diffuseColor.rgb*lampPower*(.18+.9*freightTone.y);\n#include <opaque_fragment>')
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
   // Plimsoll disc and seasonal load lines.
   ring(x,1.94,7,.35,white,across)
   box(x,1.94,7,.06,.061,1.1,white)
   box(x,2,6,.06,1.12,.065,white)
   for(let j=0;j<5;j++)box(x,1.52+.24*j,5.8,.06,.058,.44,white)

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
    for(const z of [-14,4])for(let i=0;i<8;i++){
     const u=z-6.13+i*1.75
     box(s*4.72,5.57,u,.37,.52,.17,slate)
     box(s*4.89,5.72,u,.19,.21,.32,yellow)
    }
    bar([s*.31,14.52,-5.24],[s*.26,9.12,-18.94],.047,metal)
    cyl(s*.21,9.07,-18.94,.315,.19,slate,axle)
    box(s*.93,9.74,-4.16,.48,1.26,.58,dark)
   }else{
    for(let j=0;j<6;j++){
     const z=-18.34+6.11*j
     for(const a of sides){
      const u=z+a*2.87
      box(s*4.93,5.03,u,.28,.37,.42,yellow)
      bar([s*5.16,4.93,u+a*.31],[s*4.93,7.4,u-a*.91],.041,metal)
      box(s*4.9,7.44,u,.13,.18,.26,brass)
     }
    }
   }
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
  if(load==='holds'){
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
