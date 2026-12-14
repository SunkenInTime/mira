import {somaFrame,somaSkeleton} from './soma.js'

// Previous bakes stay accessible by direct link. The motion reel only
// plays Runway. The canonical rig is optional and uses the same clock.
export function createStrideView(s,step,source){
 const el=id=>document.getElementById(id)
 const canvas=el('sourceFigure'),ctx=canvas.getContext('2d')
 const names={original:'Original',soma:'SOMA',refined:'Refined',runway:'Runway'}
 s.walk='runway'
 s.source=false
 function select(version,overlay=false){
   s.walk=Object.hasOwn(names,version)?version:'runway'
   s.source=overlay
 }
 function sync(){
   const direct=s.mode===6&&s.walk==='soma'&&!s.neutral
   document.body.classList.toggle('directWalk',direct)
   canvas.hidden=!showing()
 }
 function address(){
   // Keep a direct link to the currently selected version shareable.
   if(!/^https?:$/.test(location.protocol))return
   const url=new URL(location.href),q=url.searchParams
   if(q.get('view')!=='walk'){
     url.search=''
     q.set('view','walk')
   }
   q.set('stride',s.walk)
   for(const [flag,on] of [['source',s.source],['eva',s.eva]]){
     if(on)q.set(flag,'1')
     else q.delete(flag)
   }
   if(el('play').getAttribute('aria-label')==='Play')q.set('at',Number(s.time.toFixed(6)))
   else q.delete('at')
   if(url.href!==location.href)try{window.history.replaceState(window.history.state,'',url)}catch{}
 }
 function keypress(key){
   if(key==='s'){source(!s.source);sync()}
   else if(key===','||key==='.')step(key===','?-1:1)
   else return
   address()
 }
 function showing(){
   return s.mode===6&&s.source&&!s.neutral&&!s.guides&&document.body.dataset.camera==='3'&&
     !document.body.classList.contains('panelOpen')&&s.follow!=='joint'
 }
 function offset(){
   return showing()?-Math.min(.438,.377*innerHeight/innerWidth):0
 }
 function paint(){
   const visible=showing()
   if(canvas.hidden===visible)canvas.hidden=!visible
   if(!visible)return
   const frame=somaFrame(s.time,s.eva)
   const w=innerWidth,h=innerHeight,dpr=Math.min(2,devicePixelRatio||1)
   const width=Math.round(w*dpr),height=Math.round(h*dpr)
   if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
   ctx.setTransform(dpr,0,0,dpr,0,0)
   ctx.clearRect(0,0,w,h)
   // 1 metre in the decoded take occupies 100 scene units. Only the
   // steadily advancing belt is removed. Do not apply Mira's IK pose,
   // proportions, root height, foot flex or joint offsets to this plot.
   const cx=w*(.5-.59*offset()),cy=h*(1-(s.gate||0))*.5
   const sn=Math.sin(s.angle),c=Math.cos(s.angle),p=Math.sin(s.pitch),q=Math.cos(s.pitch)
   const f=h/(2*Math.tan(.5*s.fov)),d=Math.max(150,s.dist)
   const k=Math.min(1.6,Math.max(.65,f/d*.32))
   function project(x,y,z){
     x=x*100-s.at[0];y=y*100-s.at[1];z=z*100-s.at[2]
     const u=sn*x+c*z,depth=q*u+p*y,scale=f/Math.max(8,d-depth)
     return [cx+(c*x-sn*z)*scale,cy+(p*u-q*y)*scale,depth]
   }
   const pts=frame.positions.map(([x,y,z])=>project(x,y,z-frame.travel))
   const links=[]
   for(let i=1;i<pts.length;i++){
     const a=pts[somaSkeleton.parents[i]],b=pts[i]
     links.push({a,b,i,z:a[2]+b[2]})
   }
   links.sort((a,b)=>a.z-b.z)
   ctx.lineCap='round'
   const left='#ff9664',right='#8ed6da',centre='#f5edda'
   function line(a,b,color,size){
     ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1])
     ctx.strokeStyle=color;ctx.lineWidth=size;ctx.stroke()
   }
   function dot(a,r,color){
     ctx.beginPath();ctx.arc(a[0],a[1],r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()
   }
   // Ground ticks on the original SOMA floor move at network speed.
   for(let i=-6;i<=7;i++){
     const z=(i-(frame.travel*10%1))*.1
     const fade=Math.max(0,1-Math.abs(z)/.65)
     ctx.globalAlpha=.28*fade
     line(project(-.17,0,z),project(.17,0,z),centre,1)
   }
   ctx.globalAlpha=1
   for(const {a,b,i,z} of links){
     const hand=[14,15,20,21].includes(i)
     const thin=i===7||i===8||i===9||hand
     const color=somaSkeleton.names[i].startsWith('Left')?left:
       somaSkeleton.names[i].startsWith('Right')?right:centre
     const rad=k*(thin?1.65:i===6?5.3:3.65)
     const width=k*(thin?1.4:i>=1&&i<=6?3.8:2.9)
     ctx.globalAlpha=Math.min(1,Math.max(.49,.87+z*.005))
     line(a,b,'#091014a3',width+2*k);line(a,b,color,width)
     dot(b,rad+k,'#101215');dot(b,rad,color)
     if(!thin)dot(b,rad*.5,'#182126')
   }
   ctx.globalAlpha=1
   dot(pts[0],4.3*k,centre);dot(pts[0],2*k,'#101215')
   // Each foot's two dots are the original heel and toe confidences.
   const floor=project(0,0,0)[1]
   const y=Math.min(h-48,floor+Math.max(21,k*22))
   if(y>h*.45&&s.dist>305&&!document.body.classList.contains('clean')){
     ctx.textAlign='center';ctx.textBaseline='middle'
     ctx.font='600 '+(w<680?11:13)+'px Barlow, sans-serif'
     ctx.fillStyle=centre;ctx.fillText('SOMA',cx,y)
     for(const [i,c] of frame.contacts.entries()){
       const side=i<2?-1:1
       const x=cx+side*(32+9*(i%2))
       dot([x,y],3.6,'#081216')
       ctx.globalAlpha=.22+.78*c
       dot([x,y],3,i<2?left:right)
     }
     ctx.globalAlpha=1
   }
 }
 return {paint,offset,sync,address,keypress,select,name:()=>names[s.walk]}
}
