window.Instruments=(()=>{
 const lang=(...s)=>s[['ko','en','ja','zh'].indexOf(I18n.language)]||s[1]
 const html=(tag,parent,id,content)=>{
  const a=document.createElement(tag);a.id=id;a.dataset.noI18n='';a.innerHTML=content;parent.appendChild(a);return a
 }
 const symbols={
  stages420:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',
  'free-start':'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M16.6 7.4l-3 6.2-6.2 3 3-6.2z',
  'tutorial-start':'M3 4q6-1 9 2 3-3 9-2v15q-5-1-9 2-4-3-9-2zM12 6v15',
  config420:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  lang420:'M2 12h20M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20M12 2q9 10 0 20-9-10 0-20',
  course:'M3 18q3-1 4-8l5-1 4-4h4v7l-7 6H3zM2 21h19M11 8V3m-3 1h6',
  fuel:'M3 21h12M5 20V4h8v16M5 10h8m0 2h2q2 0 2 2v2c0 3 4 3 4 0V8l-4-4m2 3v3h2',
  arrow:'M3 12h17m-7-7 7 7-7 7',
  ship:'M3 12l9-3 9 3-3 6H6zM6 11V5h12v6M12 5V2m0 7v9M3 21h18',
  azimuth:'M12 1v4m0 14v4M1 12h4m14 0h4M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M9 15l3-7 3 7',
  view:'M2 11Q12-2 22 11 12 24 2 11M12 8a3 3 0 1 0 0 6 3 3 0 0 0 0-6'
 }
 function svg(icon){
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65"><path d="'+symbols[icon]+'"/></svg>'
 }
 for(const id of ['stages420','free-start','tutorial-start','config420','lang420','cycle-view']){
  const icon=svg(id==='cycle-view'?'view':id)
  const b=$(id)
  function inject(){if(!b.querySelector('svg'))b.insertAdjacentHTML('afterbegin',icon)}
  inject();new MutationObserver(inject).observe(b,{childList:true})
 }
 $('campaign-start').insertAdjacentHTML('beforeend',svg('arrow'))
 // Custom ship silhouettes with eleven-metre beam massing.
 const profiles=[
  'M4 25h10v-3h5v-9h5V9h12l2 5h-3v6h7v-4h4v5l12-2-4 10-9 3H11L5 30zM26 9V3h2v6m4-5h-9M21 16h13',
  'M4 23h15V12h5V9h12v4h4v9h12v-3h6l-3 9-7 4H13l-8-3zM29 9V2h1v7m-5-4h10M20 16h19',
  'M4 24h21V12h4V8h9l2 8h4v5l15-3-5 9-10 5H10l-4-3zM31 8V2h1v6m-4-3h8M15 24v-7h6v7',
  'M4 24h8v-4h9v-9h6V7h10l3 8h5v6l14-3-5 10-10 4H10zM29 7V2h1v5m-5-3h9M21 16h18'
 ]
 document.querySelectorAll('#options420 button').forEach((b,i)=>{
  b.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 64 37"><path d="'+profiles[i]+'" fill="currentColor" fill-opacity=".35" stroke="currentColor" stroke-width="1.5"/><path d="M4 35h54" fill="none" stroke="currentColor" stroke-width="1"/></svg>')
 })
 const header=html('section',hudLine,'navDisplay',
  '<div class="sog"><b id="sog"></b><small>kn</small></div>'+
  '<div class="bearing"><canvas width="440" height="58" id="compassTape"></canvas><strong id="heading"></strong></div>'+
  '<div class="reserves"><span>'+svg('ship')+'<i><u id="hullBar"></u></i><b id="navHull"></b></span><span>'+svg('fuel')+'<i><u id="fuelBar"></u></i><b id="navFuel"></b></span></div>')
 const cv=$('compassTape'),g=cv.getContext('2d'),tape=$('heading')
 const status=html('div',stats,'voyageLine','<span id="routeCode"></span><span id="shortStage"></span><span id="movingCraft"></span>')
 // Wide displays use the clear corners of the scene. Keep a single copy of each
 // readout and its original listeners when returning to compact / bridge mode.
 const wide=matchMedia('(min-width:1100px) and (min-height:600px) and (orientation:landscape)')
 const ribbon=html('section',$('hud-stack'),'watchLog','')
 const signals=['message','environment-meters','barge-status','movingCraft'].map(id=>{
  const node=$(id),slot=document.createComment(id)
  node.before(slot)
  return {node,slot}
 })
 const statusSlot=document.createComment('voyage')
 status.before(statusSlot)
 const view=$('cycle-view'),viewSlot=document.createComment('camera')
 view.before(viewSlot)
 let expanded=false
 function layout(){
  const next=wide.matches&&cameraView!=='bridge'&&cameraView!=='map'&&!training
  if(next===expanded)return
  expanded=next;document.body.classList.toggle('wideWatch',next)
  $('map4').style.removeProperty('top')
  $('map4').style.removeProperty('right')
  if(next){
   ribbon.append(status,...signals.map(v=>v.node))
   $('controls').before(view)
  }else{
   statusSlot.after(status)
   for(const {node,slot} of signals)slot.after(node)
   viewSlot.after(view)
  }
  lastH=-1
 }
 // North-up plot centred on the tug. Geometry is reused between 160 ms scans.
 const tau=2*Math.PI
 let plot
 function survey(l){
  const coast=new Path2D(),berths=new Path2D(),guide=new Path2D()
  function line(p,pts,close){
   if(!pts?.length)return
   p.moveTo(...pts[0])
   for(let i=1;i<pts.length;i++)p.lineTo(...pts[i])
   if(close)p.closePath()
  }
  for(const land of l.landShapes||[]){
   line(coast,land.outer,true)
   for(const hole of land.holes||[])line(coast,hole,true)
  }
  for(const o of l.obstacles||[]){
   if(o.terrain)continue
   const path=o.type==='quay'?coast:berths
   const c=Math.cos(o.h||0),r=Math.sin(o.h||0)
   line(path,[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[
    o.x+.5*(i*c*o.w-j*r*o.l),o.y+.5*(i*r*o.w+j*c*o.l)
   ]),true)
  }
  line(guide,l.guidance||l.route,false)
  return {l,coast,berths,guide}
 }
 function chart(mini){
  if(!expanded)return false
  const l=currentStage()
  if(plot?.l!==l)plot=survey(l)
  if(mini.width!==400)mini.width=mini.height=400
  const k=mini.getContext('2d')
  const x=s.x,y=s.y,R=175,ivory='#fff8e1',gold='#f6ca76',ink='#0b1d20'
  const ring=(x,y,r)=>{k.beginPath();k.arc(x,y,r,0,tau)}
  const ray=(x,y,a,b)=>{k.beginPath();k.moveTo(x,y);k.lineTo(a,b);k.stroke()}
  k.resetTransform();k.clearRect(0,0,400,400)
  k.save();k.translate(200,200)
  ring(0,0,198);k.fillStyle='rgba(5,19,23,.88)';k.fill()
  k.strokeStyle='#f2dea19a';k.lineWidth=2;k.stroke()
  k.save();ring(0,0,R);k.clip()
  k.scale(R/200,R/200);k.translate(-x,-y)
  k.fillStyle='#455f5c';k.fill(plot.coast,'evenodd')
  k.strokeStyle='#829d94';k.lineWidth=2;k.stroke(plot.coast)
  k.fillStyle='#afc0ad';k.fill(plot.berths)
  k.strokeStyle='#d2ebde24';k.lineWidth=1.7
  for(let px=Math.floor(x/50)*50-200;px<x+200;px+=50)ray(px,y-200,px,y+200)
  for(let py=Math.floor(y/50)*50-200;py<y+200;py+=50)ray(x-200,py,x+200,py)
  ring(x,y,100);k.strokeStyle='#cde7de66';k.stroke()
  k.strokeStyle=gold;k.lineWidth=3;k.setLineDash([8,6]);k.stroke(plot.guide);k.setLineDash([])
  const cp=s.courseProgress?.index||0
  for(const p of l.course||[]){
   ring(p.x,p.y,4.5);k.fillStyle=gold;k.fill()
  }
  for(const p of [l.intermediate,l.goal])if(p){
   k.save();k.translate(p.x,p.y);k.rotate(p.angle||0)
   k.strokeStyle=p===l.goal?'#8bf4da':gold;k.fillStyle=k.strokeStyle+'44'
   k.fillRect(-p.width/2,-p.length/2,p.width,p.length)
   k.strokeRect(-p.width/2,-p.length/2,p.width,p.length);k.restore()
  }
  const next=l.course?.[cp]||l.goal
  if(next){
   const dx=next.x-x,dy=next.y-y,q=Math.min(1,185/Math.max(.1,Math.hypot(dx,dy)))
   k.save();k.translate(x+q*dx,y+q*dy);k.rotate(Math.PI/4)
   k.fillStyle=ink;k.fillRect(-9,-9,18,18);k.strokeStyle=gold;k.strokeRect(-9,-9,18,18)
   k.fillStyle=gold;k.fillRect(-4,-4,8,8);k.restore()
  }
  for(const boat of Stages.traffic(s,l)){
   k.strokeStyle='#ff967e';k.lineWidth=3
   ray(boat.x,boat.y,boat.x+boat.vx*15,boat.y+boat.vy*15)
   ring(boat.x,boat.y,6);k.fillStyle='#ff927a';k.fill()
  }
  if(s.barge){
   const b=s.barge
   if(b.connected){k.strokeStyle=ivory;ray(x,y,b.x,b.y)}
   k.save();k.translate(b.x,b.y);k.rotate(b.h);k.fillStyle='#eca962'
   const w=b.hullWidth||12,h=b.hullLength||36;k.fillRect(-w/2,-h/2,w,h);k.restore()
  }
  k.translate(x,y);k.rotate(s.h);k.strokeStyle='#fff8e199';k.lineWidth=2
  ray(0,-24,0,-77);k.beginPath();k.moveTo(0,-21);k.lineTo(13,13);k.lineTo(0,7);k.lineTo(-13,13);k.closePath()
  k.strokeStyle=ink;k.lineWidth=5;k.stroke();k.fillStyle=ivory;k.fill();k.restore()
  ring(0,0,R);k.lineWidth=2;k.strokeStyle='#aad4ca88';k.stroke()
  k.strokeStyle='#cde5d9a9'
  for(let i=0;i<72;i++){
   if(i>1&&i<71)ray(0,-177,0,i%9===0?-193:i%3===0?-189:-183)
   k.rotate(tau/72)
  }
  k.fillStyle=gold;k.font='700 27px Barlow,sans-serif';k.textAlign='center';k.fillText('N',0,-172)
  k.fillStyle=ink;k.fillRect(-46,132,92,29);k.fillStyle=ivory;k.font='700 24px Barlow,sans-serif';k.fillText('200 m',0,155)
  k.restore()
  return true
 }
 const flags=html('div',document.body,'shipAdvisory','')
 flags.hidden=true;flags.setAttribute('role','status')
 let lastH=-1,lastTime=-100
 function heading(d){
  if(Math.abs(d-lastH)<.12)return
  lastH=d
  tape.textContent=String(Math.round(d)%360).padStart(3,'0')+'°'
  g.clearRect(0,0,440,58);g.textAlign='center';g.font='600 21px Pretendard, sans-serif'
  for(let i=Math.floor(d/5)-11;i<d/5+12;i++){
   const x=220+(i*5-d)*4.1,deg=((i*5)%360+360)%360,large=deg%15===0
   const name=['N','NE','E','SE','S','SW','W','NW'][deg/45]
   g.fillStyle=name?'#f8cd72':'#bcd1d5'
   if(large&&x>20&&x<420&&Math.abs(x-220)>(innerWidth<660?86:71))g.fillText(name||String(deg),x,43)
   g.fillRect(x-1,3,2,large?15:8)
  }
  g.fillStyle='#ffbe61';g.beginPath();g.moveTo(212,0);g.lineTo(228,0);g.lineTo(220,14);g.fill()
 }
 const labels=['sog','navHull','navFuel','shortStage','movingCraft'].map($)
 function text(n,value){if(n.textContent!==value)n.textContent=value}
 function update(){
  if(home.open)return
  const now=performance.now();if(now-lastTime<65)return;lastTime=now
  layout()
  const mini=$('map4')
  if(!expanded&&mini.width!==220)mini.width=mini.height=220
  const l=currentStage(),speed=Math.hypot(s.vx,s.vy)*1.94384
  const d=(s.h*180/Math.PI+360)%360
  const hull=Math.ceil(s.integrity),fuel=Math.ceil(s.fuel)
  heading(d)
  text(labels[0],speed.toFixed(2))
  text(labels[1],hull+'%');text(labels[2],s.metered?fuel+'%':'—')
  $('hullBar').style.width=hull+'%';$('fuelBar').style.width=fuel+'%'
  header.classList.toggle('lowHull',hull<35);header.classList.toggle('lowFuel',fuel<15)
  const stage=training?lang('조종 훈련','Training','操縦訓練','训练'):playMode==='free'?lang('자유연습','Free practice','自由練習','自由练习'):
     String(stageIndex+1).padStart(2,'0')+'  /  '+(I18n.language==='ko'?l.name:l.nameEn)
  text(labels[3],expanded&&playMode==='stage'?(I18n.language==='ko'?l.name:l.nameEn):stage)
  text($('routeCode'),playMode==='stage'?'ROUTE  '+String(stageIndex+1).padStart(2,'0')+'    /    '+Stages.levels.length:'FREE  SAIL')
  let risk=null,nearest=Infinity
  const ships=Stages.traffic(s,l)
  for(const b of ships){
   let p=s,dx=b.x-p.x,dy=b.y-p.y
   if(s.barge?.connected&&Math.hypot(dx,dy)>Math.hypot(b.x-s.barge.x,b.y-s.barge.y)){
    p=s.barge;dx=b.x-p.x;dy=b.y-p.y
   }
   const dist=Math.hypot(dx,dy),vx=b.vx-p.vx,vy=b.vy-p.vy
   nearest=Math.min(dist,nearest)
   const sec=Math.max(0,Math.min(13,-(dx*vx+dy*vy)/(vx*vx+vy*vy+.00001)))
   const projected=Math.hypot(dx+sec*vx,dy+sec*vy)
   const clearance=(b.l+(p.hullLength||28))/2+6
   if(dist<clearance+2||sec>0&&projected<clearance&&dist<92){
    const side=(dx*Math.cos(s.h)+dy*Math.sin(s.h))>0
    if(!risk||dist<risk.dist)risk={dist,side}
   }
  }
  text(labels[4],ships.length?lang('통항선 ','Traffic ','航行船 ','通航船 ')+ships.length+lang('척','', '隻','艘')+'   ·   '+lang('최근접 ','Nearest ','最寄り ','最近 ')+Math.round(nearest)+' m':'')
  flags.hidden=!risk||paused||gameStatus!=='playing'||menu.open
  if(!flags.hidden)text(flags,lang('접근 주의','Close traffic','接近注意','注意来船')+'  /  '+(risk.side?lang('우현','Starboard','右舷','右舷'):lang('좌현','Port','左舷','左舷'))+'  '+Math.round(risk.dist)+' m')
  header.setAttribute('aria-label',stage+' · '+labels[0].textContent+' kn · '+tape.textContent)
 }
 document.addEventListener('pointerup',e=>{
  if(e.target?.closest?.('button')&&!document.querySelector('dialog[open]')&&!menu.open&&e.pointerType!=='touch')e.target.closest('button').blur()
 })
 const ids=[['prev420','이전 선박','Previous vessel'],['next420','다음 선박','Next vessel'],['fold420','항해 정보 접기 · 펼치기','Toggle instruments'],['cycle-view','추적 · 조타실 · 탑뷰 · 해도','Chase · Bridge · Top · Chart'],['lang420','언어 변경','Language']]
 const tip=html('aside',document.body,'pilotHint','');tip.hidden=true
 let timer=null
 function hide(){clearTimeout(timer);tip.hidden=true}
 for(const [id,ko,en] of ids){
  const b=$(id)
  b.addEventListener('pointerenter',e=>{
   if(e.pointerType!=='mouse')return
   hide();timer=setTimeout(()=>{
    if(!b.matches(':hover')||b.hidden)return
    const target=b.closest('dialog')||document.body
    target.append(tip);tip.textContent=I18n.language==='ko'?ko:b.getAttribute('aria-label')&&['prev420','next420'].includes(id)?b.getAttribute('aria-label'):en
    tip.hidden=false;const r=b.getBoundingClientRect()
    tip.style.left=Math.max(8,Math.min(innerWidth-tip.offsetWidth-8,r.left+(r.width-tip.offsetWidth)/2))+'px'
    tip.style.top=Math.min(innerHeight-tip.offsetHeight-8,r.bottom+7)+'px'
   },480)
  })
  b.addEventListener('pointerleave',hide);b.addEventListener('pointerdown',hide)
 }
 addEventListener('resize',hide)
 return {update,chart}
})()

