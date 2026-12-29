// North-up electronic chart. Same northing, zoom, pan and world units as MapCamera.
// Cache static coastlines until the camera moves. Dynamic symbols stay true to the physics.
window.Plotter=(()=>{
 const surface=document.createElement('canvas'),base=document.createElement('canvas')
 surface.id='plotter';surface.hidden=true;surface.setAttribute('aria-hidden','true')
 document.body.append(surface)
 const ctx=surface.getContext('2d',{alpha:false}),paper=base.getContext('2d',{alpha:false})
 const amber='#ffcc6b',jade='#72efcd',white='#fbf7ea',deep='#062334'
 let previous=null,lod='',r=1,k=1,w,h,x0,y0
 const X=x=>x*k+x0,Y=y=>y*k+y0
 function poly(g,points,close=true){
  g.beginPath()
  for(const [x,y] of points)g.lineTo(X(x),Y(y))
  if(close)g.closePath()
 }
 function line(g,x,y,u,v,color,width,dash=[]){
  g.strokeStyle=color;g.setLineDash(dash);g.lineWidth=width
  g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();g.setLineDash([])
 }
 function label(g,text,x,y,color,size=12,align='center'){
  g.font='660 '+size+'px Pretendard, sans-serif';g.textAlign=align;g.textBaseline='middle'
  g.lineJoin='round';g.lineWidth=3;g.strokeStyle=deep;g.strokeText(text,x,y)
  g.fillStyle=color;g.fillText(text,x,y)
 }
 function circle(g,x,y,r,stroke,fill,width=1.2){
  g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.lineWidth=width
  if(fill){g.fillStyle=fill;g.fill()}
  if(stroke){g.strokeStyle=stroke;g.stroke()}
 }
 function hull(g,p,width,length,fill,edge){
  g.save();g.translate(X(p.x),Y(p.y));g.rotate(p.h||0)
  const L=Math.max(length*k*.5,4),B=Math.max(width*k*.5,2.3)
  g.beginPath();g.moveTo(0,-L);g.lineTo(B,-L*.47);g.lineTo(B,L*.84);g.lineTo(.75*B,L)
  g.lineTo(-B*.75,L);g.lineTo(-B,L*.84);g.lineTo(-B,-L*.47);g.closePath()
  g.fillStyle=fill;g.fill();g.lineWidth=1.15;g.strokeStyle=edge;g.stroke()
  g.fillStyle=edge;g.fillRect(-B*.62,-L*.19,B*1.24,.37*L)
  g.restore()
 }
 function zone(g,a,color,name){
  const b=a.width*k,d=a.length*k
  g.save();g.translate(X(a.x),Y(a.y));g.rotate(a.angle||0)
  g.fillStyle=color+'30';g.fillRect(-b/2,-d/2,b,d)
  g.strokeStyle=color;g.setLineDash([5,3]);g.lineWidth=1.6;g.strokeRect(-b/2,-d/2,b,d)
  g.restore()
  const side=a.x<0?-1:1,off=.5*Math.abs(Math.sin(a.angle||0)*d)+.5*Math.abs(Math.cos(a.angle||0)*b)+8
  label(g,name,X(a.x)+side*off,Y(a.y),color,12,side<0?'right':'left')
 }
 function draft(g,l,progress){
  g.setTransform(r,0,0,r,0,0)
  g.fillStyle='#103b4f';g.fillRect(0,0,w,h)
  for(const land of l.landShapes||[]){
   poly(g,land.outer)
   for(const ring of land.holes){
    g.moveTo(X(ring[0][0]),Y(ring[0][1]))
    for(const [x,y] of ring)g.lineTo(X(x),Y(y))
    g.closePath()
   }
   g.strokeStyle='#22607a';g.lineWidth=13;g.stroke()
   g.fillStyle='#405863';g.fill('evenodd')
   g.strokeStyle='#a0b7b3';g.lineWidth=1.15;g.stroke()
  }
  for(const b of l.facilities||[]){
   g.save();g.translate(X(b.x),Y(b.y));g.rotate(b.h||0)
   g.fillStyle='#364e59';g.fillRect(-b.w*k/2,-b.d*k/2,b.w*k,b.d*k)
   g.strokeStyle='#61747a';g.lineWidth=.7;g.strokeRect(-b.w*k/2,-b.d*k/2,b.w*k,b.d*k);g.restore()
  }
  window.CoopHarbor?.drawChart(g,l,X,Y,k)
  if(l.legacyQuay!==false){g.fillStyle='#495d68';g.fillRect(X(64),Y(-300),300*k,600*k)}
  const step=[5,10,20,25,50,100,200,500,1000].find(n=>n*k>=60)||1000
  const size=k*step
  for(let x=x0%size;x<w;x+=size)line(g,x,0,x,h,'#b4e0e026',.85)
  for(let y=y0%size;y<h;y+=size)line(g,0,y,w,y,'#b4e0e026',.85)
  for(const o of l.obstacles){
   if(o.terrain)continue
   if(o.type==='quay'){
    g.save();g.translate(X(o.x),Y(o.y));g.rotate(o.h||0);g.fillStyle='#647d85';g.fillRect(-o.w*k*.5,-o.l*k*.5,o.w*k,o.l*k);g.restore()
   }else hull(g,o,o.w,o.l,'#849ba4','#b0bdbe')
  }
  if(!training){
   if(l.intermediate)zone(g,l.intermediate,progress.stopped?jade:amber,TugNavigation.berthName(true))
   zone(g,l.goal,jade,TugNavigation.berthName(false,!!l.intermediate))
   if(l.route?.length){
    poly(g,l.guidance||l.route,false);g.strokeStyle='#072f42';g.lineWidth=3;g.stroke()
    g.setLineDash([6,5]);g.strokeStyle='#9ce6dd';g.lineWidth=1.7;g.stroke();g.setLineDash([])
    for(const point of l.course||[])if(!point.stop)circle(g,X(point.x),Y(point.y),3,'#cee0d8',deep)
   }
  }
  const ox=w*.5,oy=h-16
  line(g,ox-size/2,oy,ox+size/2,oy,white,1.6)
  for(const u of [-.5,0,.5])line(g,ox+u*size,oy-4,ox+u*size,oy+3,white,1.6)
  label(g,step+' m',ox,oy-14,white,11)
  const px=w>690?64:34,py=h>w?Math.min(h*.32,212):h>460?116:107
  circle(g,px,py,19,'#9ac1cb88','#092536aa')
  line(g,px-25,py,px+25,py,'#9ac1cba8',.75)
  line(g,px,py-22,px,py+25,'#9ac1cba8',.75)
  g.beginPath();g.moveTo(px,py-17);g.lineTo(px+7,py+10);g.lineTo(px,py+5);g.lineTo(px-7,py+10);g.closePath()
  g.fillStyle=white;g.fill();label(g,'N',px,py-30,white)
 }
 function draw(l,progress){
  const shown=!home.open&&cameraView==='map'&&activeCamera===mapCamera
  if(surface.hidden===shown)surface.hidden=!shown
  if(!shown)return false
  w=innerWidth;h=innerHeight;r=Math.min(devicePixelRatio||1,1.75,Math.sqrt(3400000/(w*h)))
  k=h/(mapCamera.top-mapCamera.bottom)
  x0=w/2-mapCamera.position.x*k;y0=h/2-mapCamera.position.z*k
  const id=[w,h,r,k,x0,y0,progress.stopped,I18n.language].join(',')
  if(l!==previous||id!==lod){
   if(surface.width!==Math.floor(w*r)||surface.height!==Math.floor(h*r)){
    surface.width=base.width=Math.floor(w*r);surface.height=base.height=Math.floor(h*r)
   }
   draft(paper,l,progress);previous=l;lod=id
  }
  ctx.resetTransform();ctx.drawImage(base,0,0)
  ctx.scale(r,r)
  const next=l.course?.[progress.index]
  if(next){
   circle(ctx,X(next.x),Y(next.y),Math.max(6,next.radius*k),amber+'a0',amber+'1a')
   circle(ctx,X(next.x),Y(next.y),4,deep,amber)
  }
  const x=X(s.x),y=Y(s.y)
  window.CoopMission?.drawChart(ctx,X,Y,hull,line,circle)
  const barge=s.barge
  if(barge){
   if(window.StageCoop?.drawBargeChart(ctx,X,Y,line,circle)){}
   else if(barge.connected)line(ctx,x,y,X(barge.x),Y(barge.y),white,1.5)
   else{
    const p=Barge.pickupTarget(barge),a=X(p.x),b=Y(p.y)
    circle(ctx,a,b,7*k,white,'#ffffff20')
    line(ctx,a,b,a+Math.sin(barge.h)*13*k,b-Math.cos(barge.h)*13*k,white,1.6)
    label(ctx,TugNavigation.select('연결','Connect','接続','连接','Sambungkan'),a,b+7*k+12,white,11)
   }
   hull(ctx,barge,barge.hullWidth||12,barge.hullLength||36,'#cf9652',white)
  }
  for(const p of Stages.traffic(s,l)){
   const a=X(p.x),b=Y(p.y),c=p.waiting?'#ffb577':'#87dafa'
   line(ctx,a,b,X(p.x+p.vx*18),Y(p.y+p.vy*18),c,1,[3,3])
   hull(ctx,p,p.w,p.l,c,'#d7f5ff')
  }
  const outer=Math.max(14,17*k)
  circle(ctx,x,y,outer,'#ffce6e99','#ffce6e0d')
  line(ctx,x,y,x+Math.sin(s.h)*(outer+28),y-Math.cos(s.h)*(outer+28),amber,1.5)
  hull(ctx,s,11,28,amber,'#fff7e9')
  return true
 }
 return {draw}
})()
