import {smooth,shankRise} from './motion.js'
import {advanceIdle} from './presence.js'
import {driftFrame,crosswind} from './cues.js'

// Editorial times in seconds. Every splice is a whole frame at 30 or
// 60 Hz. Each shot has a separate camera, focus distance and light cue.
export const cuts=[
  {at:0,   id:'wink',    name:'Wink'},
  {at:2.8, id:'iris',    name:'Iris'},
  {at:6.2, id:'breeze',  name:'Breeze'},
  {at:9.6, id:'runway',  name:'Runway'},
  {at:16.2,id:'zero',    name:'Zero G'},
  {at:21.8,id:'tuck',    name:'Hair tuck'},
  {at:25.2,id:'contact', name:'Contact'}
]
export const reelLength=28
export const cutAt=t=>Math.max(0,cuts.findLastIndex(c=>c.at<=t))
export const cutEnd=i=>cuts[i+1]?.at??reelLength

// This is also the capture path. Leave the visitor's studio, pointer IK,
// selected outfit and comparison pose entirely out of the performance.
// Resolve camera and pose from time. Only the loose fibres and pupil need
// a history, and they are released when a shot changes or we jump in time.
export function showFrame(seconds,aspect,previous=null){
 const clock=Math.max(0,Math.min(seconds,reelLength))
 const index=cutAt(clock),shot=cuts[index],t=clock-shot.at
 const u=t/(cutEnd(index)-shot.at),ramp=smooth(0,1,u)
 const travel=.48*ramp+.52*u
 const shift=previous===null?0:clock-previous
 const cut=previous===null||index!==cutAt(previous)||shift<0||shift>.12
 const s={time:t,clock,screening:true,mode:0,angle:0,pitch:0,at:[0,153,0],dist:105,
   exposure:.943,cool:.035,light:-.7,film:0,material:0,follow:0,
   gate:0,aperture:.6,eva:false,expression:{},fov:.52,
   wind:.1,air:0,gravity:1,reseed:cut,startAdapted:cut,dt:cut?0:shift}
 // Keep the camera's physical radius and enlarge the film gate on a
 // narrow display. Perspective and eye diffraction must not depend on
 // the shape of a viewer's screen.
 function lens(radius,height,width){
   s.dist=radius
   s.fov=2*Math.atan(Math.max(height,width/aspect)/(2*radius))
 }
 switch(shot.id){
   case 'contact':{
     // Arrive just before the look of recognition. Start close enough to
     // see the eye move and approach on a shallow arc to the key side.
     s.mode=5;s.time=7.58+.962*t;s.film=1;s.follow=1
     s.angle=-.331+.455*travel;s.pitch=-.038+.082*travel
     s.light=-.867+.375*travel;s.cool=.06;s.aperture=.86;s.exposure=1
     s.at=[.32,160.81+.87*travel,4.11]
     s.frameHead=.37+.58*(1-smooth(.56,1.2,aspect))
     lens(75-17*travel,32.4-7.6*travel,24.65-4.85*travel)
     break
   }
   case 'iris':{
     // Sweep the actual area light. Keep the iris a little off axis so
     // the corneal highlight travels independently of the stroma.
     s.mode=7;s.time=0;s.follow=4;s.aperture=.43
     s.at=[3.01,160.962+shankRise,7.718]
     s.angle=.411-.625*travel;s.pitch=.053-.125*travel
     s.light=-1.33+2.64*travel;s.exposure=.935;s.cool=.04
     lens(5.92-1.31*travel,2.41-.634*travel,2.54-.54*travel)
     break
   }
   case 'breeze':{
     s.time=1.28+t;s.angle=.412-.819*travel;s.pitch=.051-.096*travel
     s.at=[1.36+2.48*Math.sin(Math.PI*u),151.33+2.19*travel,.61]
     s.breeze={t:t-.137,duration:2.18,force:4.11}
     s.wind=.19;s.air=s.breeze.force*crosswind(Math.max(0,Math.min(1,s.breeze.t/s.breeze.duration)))
     s.light=-.326-.641*travel
     lens(123-12*travel,65-6*travel,49)
     break
   }
   case 'runway':{
     s.mode=6;s.follow=3;s.time=.22+t;s.walk='runway'
     // Almost five walking cycles. Keep a little velocity at each cut and
     // spend the first and last heel strike near the face.
     const orbit=2*Math.PI*u-.372*Math.sin(2*Math.PI*u)
     const side=Math.sin(orbit)**2
     s.angle=.279-orbit;s.pitch=-.041+.075*travel+.036*side
     // The key sweeps around the back with a slight lead on the
     // shoulder. Ease slightly on the side views.
     const lamp=s.angle-.708+.24*Math.sin(2*s.angle+.56)
     s.light=Math.atan2(Math.sin(lamp),Math.cos(lamp))
     s.exposure=.984+.032*(1-Math.cos(s.angle))
     s.at=[0,90.7,1.73]
     lens(421-25*travel,219-5*travel+4*side,86+16*side)
     break
   }
   case 'zero':{
     s.mode=4;s.time=1.19+t;s.follow=3;s.wind=.018
     Object.assign(s,driftFrame(s.time,s.eva,aspect,1080,true))
     s.light=-.36+1.19*travel;s.cool=.094;s.exposure=1.01
     break
   }
   case 'tuck':{
     s.mode=8;s.time=1.127+t;s.angle=.783-.949*travel;s.pitch=.117-.103*travel
     s.light=.816-.76*travel;s.exposure=.934
     s.at=[1.95,157.89+2.15*travel,1.83]
     lens(98-18*travel,47-11*travel,33-8*travel)
     break
   }
   case 'wink':{
     s.time=1.17+t;s.follow=1
     s.angle=.172-.285*travel;s.pitch=.054-.043*travel
     s.light=-.691+.151*travel;s.exposure=.937;s.at=[.19,162.18,5.37]
     s.expression={winkTime:t,winkSide:1}
     lens(61+10*travel,30.4+4*travel,22.86)
     advanceIdle(s,0,s.time)
     break
   }
 }
 return s
}

// The live screening borrows the WebGPU canvas. It owns its transport and
// never ticks the suspended studio clock. Downloads are optional companions
// on a host that serves the portrait cut alongside the self-contained HTML.
export function createScreening({get,icon,render,release,explore,toast,aspect,rehearse}){
 const deck=get('screening'),track=get('reelScrub'),toggle=get('filmPlay')
 const copy=get('copyReel'),fallback=get('filmFallback'),movie=get('saveReel')
 const hint=get('inspectNotice'),reset=get('filmReset')
 const keyLight=get('filmLight'),take=get('exploreShot'),watch=get('watch')
 const fingers=new Map()
 let lastFrame,resume,light=null
 let turn=0,tilt=0,zoom=1,dragged=false
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
 const changed=()=>turn!==0||tilt!==0||zoom!==1||light!==null
 function frameCamera(yaw=0,pitch=0,magnify=1,azimuth=null){
   // Only change the camera. In particular keep the eye's actual focus
   // point, the lens centre, the bones, and the fibre simulation frozen.
   const id=cuts[cutAt(time)].id
   const range=id==='iris'?.48:id==='zero'||id==='runway'?Math.PI:1.58
   turn=clamp(yaw,-range,range)
   tilt=clamp(pitch,-.65*Math.min(1,range),.65*Math.min(1,range))
   zoom=clamp(magnify,.76,2.8)
   light=azimuth===null?null:clamp(azimuth,-Math.PI,Math.PI)
   hint.hidden=changed()
   reset.hidden=!hint.hidden
   redraw=true
 }
 reset.onclick=()=>{frameCamera();deck.focus({preventScroll:true})}
 const prefersStill=matchMedia('(prefers-reduced-motion: reduce)')
 let active=false,playing=false,time=0,previous=null,redraw=false
 let visibleUntil=0,quiet=false,lastIndex=-1,lastSec=-1,keyboard=false,held=false
 const hosted=/^https?:$/.test(location.protocol)
 copy.hidden=!hosted
 const available=hosted&&movie&&fallback?fetch(movie.href,{method:'HEAD'}).then(r=>{
   const found=r.ok&&r.headers.get('Content-Type')?.startsWith('video/mp4')
   if(found)movie.hidden=fallback.hidden=false
   return !!found
 }).catch(()=>false):Promise.resolve(false)
 const clock=t=>'0:'+String(Math.floor(t)).padStart(2,'0')
 get('reelFull').onclick=()=>get('full').click()
 function setHud(on){
   deck.classList.toggle('quiet',!on)
   // A hidden transport cannot steal the first tap meant to reveal it.
   for(const el of deck.children)el.inert=!on
 }
 function reveal(){
   if(!active)return
   quiet=false
   setHud(true)
   visibleUntil=performance.now()+2350
 }
 function hide(){
   quiet=true;held=keyboard=false
   deck.focus({preventScroll:true})
   setHud(false)
 }
 get('reelClean').onclick=hide
 // A still taken in a gust or a tuck needs the motion leading up to
 // it. Advance the CPU rods only, in small batches. A scrub, chapter
 // change or exit can cancel at any yield without touching the live pose.
 let revision=0,settle
 async function prepare(initial=true){
   const end=time,shot=cuts[cutAt(end)]
   if(!active||playing||end-shot.at<.034||!['breeze','zero','tuck','runway'].includes(shot.id))return
   const ticket=++revision,ratio=aspect()
   let last=null,slice=performance.now()
   for(let j=0;;j++){
     if(ticket!==revision||playing||!active)return
     const at=Math.min(end,shot.at+j/30)
     const frame=showFrame(at,ratio,last)
     if(last===null)frame.reelStart=shot.at
     rehearse(frame)
     if(at===end)break
     last=at
     if(performance.now()-slice>(initial?24:7)){
       if(initial)await new Promise(r=>setTimeout(r,0))
       else await new Promise(requestAnimationFrame)
       slice=performance.now()
     }
   }
   rehearse(null)
   previous=end;redraw=true
 }
 function select(t,seek=false){
   ++revision
   clearTimeout(settle)
   time=Math.min(reelLength,Math.max(t,0))
   const step=seek&&previous!==null&&time>=previous&&time-previous<=.067&&cutAt(time)===cutAt(previous)
   if(!step){
     previous=null
     if(seek&&!playing)settle=setTimeout(()=>prepare(false).catch(window.problem),100)
   }
   frameCamera()
   sync()
 }
 function transport(on){
   if(on&&time>=reelLength)select(0)
   if(on&&changed())frameCamera()
   if(on){++revision;clearTimeout(settle)}
   playing=on;redraw=true
   sync()
   if(!quiet)reveal()
 }
 function jump(i){
   if(i<0||i>=cuts.length)return
   select(cuts[i].at)
   reveal()
 }
 const markers=cuts.map(({at,name,id},i)=>{
   const el=document.createElement('button'),mark=document.createElement('i')
   el.textContent=name
   el.dataset.shot=id
   el.title=name+' ('+(i+1)+')'
   el.onclick=()=>jump(i)
   mark.style.flex=String(cutEnd(i)-at)
   get('shots').append(el)
   get('cutMarks').append(mark)
   return {el,mark}
 })
 function sync(){
   const idx=cutAt(time),sec=Math.floor(time)
   if(lastIndex!==idx||lastSec!==sec){
     track.setAttribute('aria-valuetext',cuts[idx].name+', '+clock(time)+' of '+clock(reelLength))
   }
   if(lastIndex!==idx){
     lastIndex=idx
     get('shotName').textContent=cuts[idx].name
     take.setAttribute('aria-label','Explore '+cuts[idx].name+' in the studio')
     for(const [j,{mark,el}] of markers.entries()){
       if(j===idx)el.setAttribute('aria-current','true')
       else el.removeAttribute('aria-current')
       mark.style.setProperty('--seen',j<idx?'100%':'0%')
     }
   }
   const progress=(time-cuts[idx].at)/(cutEnd(idx)-cuts[idx].at)
   markers[idx].mark.style.setProperty('--seen',progress*100+'%')
   const ms=Math.round(time*1000)
   if(+track.value!==ms)track.value=String(ms)
   if(sec!==lastSec){get('reelCounter').value=clock(sec);lastSec=sec}
   const kind=playing?'pause':time>=reelLength?'replay':'play'
   if(toggle.dataset.current!==kind){
     toggle.dataset.current=kind
     toggle.title=kind[0].toUpperCase()+kind.slice(1)+' (Space)'
     toggle.classList.toggle('replay',kind==='replay')
     icon(toggle,kind)
     copy.querySelector('span').textContent=playing?'Copy shot':'Copy frame'
     copy.title=playing?'Copy link to this shot':'Copy link to this frame'
     copy.setAttribute('aria-label',copy.title)
   }
 }
 toggle.onclick=()=>transport(!playing)
 // Take hold of the sun on any shot, including the moving corneal light.
 // The time, camera and pose stay still as its reflection moves.
 keyLight.oninput=()=>{
   if(playing)transport(false)
   frameCamera(turn,tilt,zoom,Number(keyLight.value)*Math.PI/180)
   if(!quiet)reveal()
 }
 track.oninput=()=>{select(+track.value/1000,true);reveal()}
 track.onpointerdown=e=>{held=true;track.setPointerCapture(e.pointerId)}
 track.onlostpointercapture=()=>{held=false;reveal()}
 track.onkeydown=e=>{
   const offset={ArrowLeft:-1,ArrowRight:1,ArrowUp:1,ArrowDown:-1}[e.key]
   if(offset){
     e.preventDefault()
     select(time+offset*(e.shiftKey?1:1/30),true)
     reveal()
   }
 }
 copy.onclick=async()=>{
   const link=new URL(location.href)
   link.search=link.hash=''
   link.searchParams.set('view','reel')
   const i=cutAt(time)
   link.searchParams.set('shot',cuts[i].id)
   if(!playing){
     link.searchParams.set('at',String(Math.floor(time*1e4)/1e4))
     if(changed()){
       link.searchParams.set('yaw',turn.toFixed(4))
       link.searchParams.set('tilt',tilt.toFixed(4))
       link.searchParams.set('zoom',zoom.toFixed(4))
       if(light!==null)link.searchParams.set('sun',String(Math.round(light*180/Math.PI)))
     }
   }
   const caption=cuts[i].name+(playing?'':' frame')
   try{
     await navigator.clipboard.writeText(link.href)
     toast(caption+' link copied')
   }catch{
     // The Clipboard API can be denied by embedded or offline viewers.
     window.prompt('Copy the '+caption+' link',link.href)
   }
 }
 deck.tabIndex=-1
 // Capture a pointer on the empty stage only. A swipe to pause and
 // orbit must never bubble into a second tap that resumes playback.
 deck.onpointerdown=e=>{
   keyboard=false
   if(e.target!==deck||e.button!==0||fingers.size===2)return
   if(!fingers.size)dragged=false
   fingers.set(e.pointerId,[e.clientX,e.clientY])
   deck.setPointerCapture(e.pointerId)
 }
 function lift(e){
   fingers.delete(e.pointerId)
   if(!fingers.size&&deck.classList.contains('turning')){
     deck.classList.remove('turning')
     redraw=true
   }
 }
 deck.onpointerup=deck.onpointercancel=deck.onlostpointercapture=lift
 deck.onpointermove=e=>{
   const p=fingers.get(e.pointerId)
   if(p){
     const dx=e.clientX-p[0],dy=e.clientY-p[1]
     if(!dragged&&Math.hypot(dx,dy)<5)return
     if(!dragged){
       dragged=true
       deck.classList.add('turning')
       if(playing)transport(false)
       if(!quiet)reveal()
     }
     if(fingers.size===2){
       const q=Array.from(fingers.values()).find(item=>item!==p)
       const span=(x,y)=>Math.max(12,Math.hypot(x-q[0],y-q[1]))
       frameCamera(turn,tilt,zoom*span(e.clientX,e.clientY)/span(...p),light)
     }else{
       const scale=2.6/Math.min(innerWidth,innerHeight)/Math.sqrt(zoom)
       frameCamera(turn-dx*scale,tilt+dy*scale,zoom,light)
     }
     fingers.set(e.pointerId,[e.clientX,e.clientY])
     return
   }
   if(!quiet&&e.pointerType==='mouse'){
     keyboard=false
     if(deck.classList.contains('quiet'))reveal()
     else visibleUntil=performance.now()+2000
   }
 }
 deck.onwheel=e=>{
   if(e.target!==deck||e.ctrlKey||e.metaKey)return
   e.preventDefault()
   if(playing)transport(false)
   frameCamera(turn,tilt,zoom*Math.exp(clamp(-e.deltaY*(e.deltaMode?.045:.0011),-.45,.45)),light)
 }
 deck.onclick=e=>{
   if(e.target!==deck||dragged)return
   if(deck.classList.contains('quiet')||e.pointerType==='touch')reveal()
   else transport(!playing)
 }
 function remember(t){
   resume=t
   const label=t!=null?'Resume reel':'Showreel'
   const action=t!=null?'Resume showreel':'Play showreel'
   watch.title=action+' (Q)'
   watch.setAttribute('aria-label',action)
   watch.querySelector('span').textContent=label
   watch.querySelector('small').textContent=clock(t??reelLength)
 }
 function open(params,fromStart=false){
   const continueAt=params||fromStart?null:resume
   remember(null)
   lastFrame=null
   active=true;document.body.classList.add('screening')
   get('ui').inert=true
   deck.hidden=false;deck.setAttribute('aria-hidden','false')
   deck.focus({preventScroll:true})
   keyboard=held=dragged=false;lastIndex=lastSec=-1
   const pos=params?.has('at')?Number(params.get('at')):NaN
   const shot=cuts.find(c=>c.id===params?.get('shot'))
   playing=!Number.isFinite(pos)&&(!params||!prefersStill.matches)
   select(Number.isFinite(pos)?pos:shot?.at??continueAt??0)
   if(params&&Number.isFinite(pos)){
     const value=(key,fallback)=>params.has(key)&&Number.isFinite(+params.get(key))?+params.get(key):fallback
     const degrees=value('sun',null)
     frameCamera(value('yaw',0),value('tilt',0),value('zoom',1),degrees===null?null:degrees*Math.PI/180)
   }
   if(params?.has('clean'))hide()
   else reveal()
 }
 function close(){
   if(!active)return
   active=false;held=false
   ++revision;clearTimeout(settle)
   fingers.clear();deck.classList.remove('turning')
   deck.hidden=true;deck.setAttribute('aria-hidden','true')
   document.body.classList.remove('screening')
   get('ui').inert=false
   release()
 }
 get('toStudio').onclick=close
 take.onclick=()=>{
   if(!active)return
   // Apply a just-scrubbed pose even if a key event came before paint.
   if(redraw||!lastFrame)tick(performance.now(),0)
   const frame=lastFrame
   remember(time<reelLength?time:null)
   close()
   explore(frame,playing)
 }
 function key(e,k){
   if(k===' '&&keyboard&&e.target.closest?.('button,a'))return
   keyboard=true
   if(k==='h'){if(deck.classList.contains('quiet'))reveal();else hide()}
   else if(k==='escape'||k==='q')close()
   else if(k==='e')take.click()
   else if(k==='r'){frameCamera();reveal()}
   else if(k==='f')get('full').click()
   else if(k===' '){transport(!playing)}
   else if(k==='tab'){reveal();return}
   else if(e.target===track||e.target===keyLight)return
   else if(k==='arrowleft'||k==='[')jump(Math.max(0,cutAt(time)-1))
   else if(k==='arrowright'||k===']')jump(Math.min(cuts.length-1,cutAt(time)+1))
   else if(/^[1-9]$/.test(k)&&+k<=cuts.length)jump(+k-1)
   else if(k==='home')jump(0)
   else return
   e.preventDefault()
 }
 function tick(now,dt,measure){
   if(!active||document.hidden&&!measure)return
   const moving=playing&&!held
   if(!redraw&&!measure&&!moving)return
   if(moving&&previous!==null&&!redraw)time=Math.min(reelLength,time+dt)
   if(time>=reelLength){playing=false;if(!quiet)reveal()}
   if(!quiet&&playing&&!held&&!keyboard&&now>=visibleUntil&&!deck.classList.contains('quiet')){
     setHud(false)
   }
   const frame=showFrame(time,aspect(),previous)
   if(frame.reseed)frame.reelStart=cuts[cutAt(time)].at
   if(measure){frame.measure=measure;frame.startAdapted=true}
   if(!playing&&!held){
     frame.angle+=turn;frame.pitch+=tilt
     if(light!==null){frame.light=light;frame.startAdapted=true}
     if(zoom!==1)frame.fov=2*Math.atan(Math.tan(.5*frame.fov)/zoom)
     frame.print=true;frame.samples=fingers.size?1:4
   }
   const degrees=Math.round(frame.light*180/Math.PI)
   if(+keyLight.value!==degrees)keyLight.value=degrees
   render(frame)
   lastFrame=frame
   redraw=false;previous=time
   sync()
 }
 return {open,close,key,tick,available,prepare,invalidate(){redraw=true},get active(){return active}}
}
