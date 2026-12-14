import {advanceIdle,noticeHair} from './presence.js'
import {createMoments,driftFrame} from './cues.js'
import {createScreening,cuts} from './showcase.js'
import {createStrideView} from './stride-view.js'
import {drawGuides,strideLens} from './guides.js'
import {createTouch} from './touch.js'
import {init} from './gpu.js'
import {mix,blend,shankRise,idleSpan,jointFrame,rig,digitControls,winkDuration} from './motion.js'
const $=id=>document.getElementById(id),all=s=>[...document.querySelectorAll(s)]
const stage=$('stage'),pi=Math.PI,limit=(x,l,h)=>Math.max(l,Math.min(h,x))
const touch=createTouch(stage)
const icons={
 up:'<path d="m6 15 6-6 6 6"/>',
 prev:'<path d="M6 5.5v13M18 5.5v13L9 12z"/>',
 next:'<path d="M18 5.5v13M6 5.5v13l9-6.5z"/>',
 hair:'<path d="M4.4 16c-.7-1.8-1.6-7 2-10.9 3.8-4.1 11.4-3.3 13.3 3.7 1.6 5.8-1.1 9.3 1.5 12.1m-17.7-.3c6.9-5.1.7-12 9.7-16.9M9.3 20.4c3.3-4.2.1-9.6 5.5-12.6m1.6 4.1q-1.6 4.9.1 8.3"/>',
 face:'<path d="M8 3H4v4m12-4h4v4M4 17v4h4m12-4v4h-4M8 10v1m8-1v1m-7 4q3 3 6 0"/>',
 touch:'<path d="M7 13V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-7 7h-1c-3 0-4-1-5-3l-4-6c-1-2 1-3 3-2l2 2Z"/>',
 wind:'<path d="M2 8h11a3 3 0 1 0-3-3m-7 7h16a2.5 2.5 0 1 0-2.5-2.5M5 16h9a2.5 2.5 0 1 1-2.5 2.5"/>',
 sliders:'<path d="M4 6h4m4 0h8M4 12h9m4 0h3M4 18h2m4 0h10"/><circle cx="10" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
 camera:'<path d="M4 6h3l2-3h6l2 3h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/>',
 expand:'<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
 hide:'<path d="m3 3 18 18M9 5.5q7-2 13 6.5-1 2-4 4M6 7q-3 2-4 5 8 11 15 5M10 10a3 3 0 0 0 4 4"/>',
 show:'<path d="M2 12q10-14 20 0-10 14-20 0Z"/><circle cx="12" cy="12" r="3"/>',
 reset:'<path d="M4 10a8 8 0 1 1 .3 5M4 4v6h6"/>',
 sun:'<circle cx="12" cy="12" r="4.8"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
 cube:'<path d="m12 2 9 5v10l-9 5-9-5V7l9-5Zm-9 5 9 5 9-5m-9 5v10"/>',
 measure:'<path d="M3 15 15 3l6 6L9 21zM12 6l3 3m-6 0 2 2m-5 1 3 3"/>',
 spin:'<path d="M5 8c-6 3-3 8 7 8s13-5 7-8M9 13l3 3-3 3M12 4v6"/>',
 drag:'<path d="M3 12h18M12 3v18M6 9l-3 3 3 3m12-6 3 3-3 3M9 6l3-3 3 3M9 18l3 3 3-3"/>',
 mouse:'<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 6v4"/>',
 pause:'<path d="M6 4h3v16H6zm9 0h3v16h-3z"/>',play:'<path d="M6 3v18l14-9z"/>',
 replay:'<path d="M4 10a8.2 8.2 0 1 1 1 7M4 4v6h6"/>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>'
}
function icon(el,k){el.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[k]+'</svg>';if(el.title)el.setAttribute('aria-label',el.title)}
all('[data-icon]').forEach(el=>icon(el,el.dataset.icon))
let toastTimer
function toast(message){$('toast').textContent=message;$('toast').style.opacity=1;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').style.opacity=0,1900)}
let failed=false
window.problem=e=>{
 failed=true
 $('ui').inert=true
 console.error(e)
 const box=$('loading')
 const wasShowing=!$('screening').hidden
 $('screening').hidden=true
 box.hidden=false;box.classList.add('failed')
 $('recovery').hidden=false
 $('reason').textContent=String(e?.message||e)
 $('retry').onclick=()=>location.reload()
 // The standalone file is also used offline. Only offer a turntable
 // when this host has the companion gallery alongside the viewer.
 if(document.baseURI.startsWith('http')){
   const link=$('stillTurn')
   const params=new URLSearchParams(location.search)
   // Keep the same link useful in mobile clients without a WebGPU device.
   if(wasShowing||params.get('view')==='reel')screening.available.then(available=>{
     if(!available||$('reelVideo'))return
     const video=document.createElement('video')
     video.id='reelVideo'
     video.controls=true;video.muted=true;video.playsInline=true
     const at=params.has('at')?+params.get('at'):cuts.find(c=>c.id===params.get('shot'))?.at
     video.src=$('filmFallback').href+(at>0&&Number.isFinite(at)?'#t='+at:'')
     video.autoplay=!noMotion.matches&&!params.has('at')
     video.onerror=()=>{video.remove();box.hidden=false}
     document.body.append(video);box.hidden=true
   })
   fetch(link.href,{method:'HEAD'}).then(r=>{
     if(r.ok&&r.headers.get('Content-Type')?.startsWith('text/html'))link.hidden=false
   }).catch(()=>{})
 }
}
window.addEventListener('unhandledrejection',e=>problem(e.reason))
let current=0,play=!matchMedia('(prefers-reduced-motion: reduce)').matches,spin=false,speed=1,dirty=true,saving=false,manual=false
let s={touch,angle:0,pitch:0,at:[0,154,0],dist:95,light:-.7,exposure:1,cool:0,eva:false,mode:0,time:0,clock:0,expression:{},material:0,fov:.52,gate:0}
const moments=createMoments()
moments.reset(s)
let idleTime=0,returned=false,hiddenAt=null
const strideView=createStrideView(s,direction=>{
 if(s.neutral)studyRest(false)
 playing(false)
 // All takes share forty 30 Hz frames per cycle. Round toward the
 // requested neighbour, even if the scrubber is between two frames.
 const t=s.time*30
 const i=direction>0?Math.floor(t+1e-7)+1:Math.ceil(t-1e-7)-1
 s.time=s.clock=((i+240)%240)/30
 s.reseed=true;scrub();dirty=true
},enabled=>{
 if(s.neutral)studyRest(false)
 s.source=enabled
 if(current!==3||s.follow==='joint')view(3)
 if(s.guides)guides(false)
 // On phones, leave enough room for both figures at full stride.
 if(!manual&&!closePlate)Object.assign(dest,standingFrame(s,innerWidth,innerHeight))
 dirty=true
})
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)hiddenAt=performance.now()
 else if(hiddenAt!=null){
   if(play&&s.presence&&performance.now()-hiddenAt>2400)returned=true
   hiddenAt=null
 }
})
let dest={},points=new Map(),history
// The old performances still have direct links and are used as study
// poses. Navigation skips those archived takes in both directions.
const motionOptions=all('[data-clip]:not([hidden])')
function mark(attr,val){
 if(attr==='clip')strideView.sync()
 for(const el of all('[data-'+attr+']')){
   const on=el.dataset[attr]==val
   el.classList.toggle('on',on)
   el.setAttribute('aria-pressed',on)
   if(attr==='panel')el.setAttribute('aria-expanded',on)
   if(attr==='clip'&&on){
     const name=val===6?strideView.name():el.textContent.trim()
     $('clipName').textContent=name
     $('browse').setAttribute('aria-label','Choose motion, current motion '+name)
     $('browse').querySelector('.photo').style.cssText=el.querySelector('.photo').style.cssText
   }
 }
}
function cycleMotion(dir){
 const n=motionOptions.length,i=motionOptions.findIndex(el=>el.classList.contains('on'))
 motionOptions[i<0?(dir>0?0:n-1):(i+dir+n)%n].click()
}
$('prev').onclick=()=>cycleMotion(-1)
$('next').onclick=()=>cycleMotion(1)
$('browse').onclick=()=>{
 panel('reel')
 if(!$('reel').hidden)(motionOptions.find(el=>el.classList.contains('on'))||motionOptions[0]).focus({preventScroll:true})
}
$('clips').onkeydown=e=>{
 const choices=all('#clips button:not([hidden])')
 const i=choices.indexOf(e.target)
 if(i<0)return
 const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-3,ArrowDown:3}[e.key]
 if(step){
   choices[(i+step+choices.length)%choices.length].focus()
   e.preventDefault()
 }
}
for(const el of all('[data-panel]')){
 el.setAttribute('aria-controls',el.dataset.panel)
 el.setAttribute('aria-expanded',false)
}
let swingPhase=0
function turn(value){
 if(value&&s.mode===4)manual=true
 if(value)mark('aspect',-1)
 if(value&&current===4)swingPhase=Math.asin(limit((pupilBearing(dest.angle)-.565)/.878,-1,1))
 spin=value;$('auto').classList.toggle('on',spin);$('auto').setAttribute('aria-pressed',spin)}
const orbitStops=[0,.683,Math.PI/2,Math.PI]
// The plate is photographed level with the wrists. Preserve this lens
// and its film height when comparing the two feet through a turn.
const platePitch=-.003532
// Centre a smaller inspection gate without moving the lens closer.
// Retain the perspective of the reference pose on a narrow display.
const closePlates={
 glove:{at:[34.03,87.93,4.79],angle:1.153,pitch:-.144,dist:30,span:16.25,width:12.7,rest:true,pilot:true,key:-17},
 scale:{at:[0,87.8,0],dist:503.75,angle:pi/24,pitch:.001,span:195.852,width:84,key:-33},
 headshot:{at:[2.03,157.89,1.66],dist:108,angle:-7*pi/48,pitch:.013,span:68,width:40,key:-71,offset:19.45},
 enamel:{at:[0,156.41,7.71],dist:53,angle:1.221,pitch:.449,span:5.46,width:5.88,lip:true,key:-47},
 rear:{at:[-.22,96.87,-1.34],dist:208,angle:2.854,pitch:.044,span:59.8,width:57.12,pilot:true},
 zipper:{at:[0,146.18,4.56],dist:26,angle:0.316,pitch:0.052,span:9.2,width:10.61,rest:true,pilot:true},
 badge:{at:[-6.08,142.64,6.45],dist:27,angle:-0.494,pitch:0.236,span:9.01,width:12.56,rest:true,pilot:true},
 shoulder:{at:[-12.48,140.65,1.29],dist:38,angle:-.88,pitch:.425,span:14.8,width:18.6,rest:true,pilot:true},
 yoke:{at:[-11.22,141.57,2.11],dist:38,angle:.246,pitch:.815,span:14.,width:16.9,rest:true,pilot:true},
 hips:{at:[-0.82,95.61,-1.68],dist:160,angle:2.345,pitch:0.053,span:56.82,width:53},
 // In the same coordinates as the ear camera, before the neck's forward
 // shift. Position and orientation then follow the skull through a gesture.
 mouth:{at:[0,156.29,7.33],dist:32,angle:0,pitch:0,span:4.62,width:8.3,lip:true,key:-40},
 turn:{at:[0,156.21,7.404],dist:41,angle:-.77,pitch:0,span:5.14,width:7.43,lip:true,key:33},
 profile:{at:[0,156.18,7.91],dist:68,angle:-pi*.5,pitch:0,span:5.95,width:7.57,lip:true,key:-15},
 lips:{at:[0,156.65,7.45],dist:22,angle:-0.141,pitch:0.026,span:8.9,width:10.5,lip:true},
 collar:{at:[1.6,141.2,2.3],dist:535.75419,angle:pi*.5,pitch:.004,span:60,width:53},
 thigh:{at:[-6.549,72.995,10.226],dist:552.6153,angle:-1.5168,pitch:.0252,span:52.227,width:47}
}
let closePlate=null,jawCamera=null
const comparison=new URLSearchParams(location.search).has('compare')
function inspectPage(name){
 for(const tab of all('#inspectTabs button')){
   const {page}=tab.dataset
   $(page+'Page').hidden=page!==name
   tab.setAttribute('aria-controls',page+'Page')
 }
 mark('page',name)
 $('surface').scrollTop=0
}
all('[data-page]').forEach(b=>b.onclick=()=>inspectPage(b.dataset.page))
inspectPage('detail')
function showTeeth(){
 panel()
 detailPose('enamel',true)
 mouthPose('grin')
}
$('enamel').onclick=$('showTeeth').onclick=showTeeth
function studyBoots(){
 panel()
 clip(6);playing(false);view(3,true)
 s.time=s.clock=.261
 dest.angle=-1.376;dest.pitch=.084
 dest.dist=Math.max(95,innerHeight/innerWidth*88)
 dest.at=[0,9.5,1.44];s.follow=null
 outside()
 document.body.classList.add('isolated')
 Object.assign(s,dest);scrub()
}
$('showBoots').onclick=studyBoots
function aspect(i,snap=false){
 view(3,snap)
 const a=orbitStops[i]
 dest.angle=a+Math.round((s.angle-a)/(2*pi))*2*pi
 dest.pitch=s.study?platePitch:0
 // Keep the studio key at the same offset for repeatable angle comparisons.
 // Free orbit keeps the room and custom lighting still.
 if(document.querySelector('[data-light="0"]')?.classList.contains('on')){
   $('angle').value=Math.round(a*180/pi)-(s.study?45:40)
   adjust();s.autoKey=true
 }
 if(snap)Object.assign(s,dest)
 mark('aspect',i)
 panel()
}
function followTurn(){
 if(s.expression.stable){Object.assign(dest,floatFrame(s,innerWidth,innerHeight));return}
 if(spin||s.neutral||s.guides||noMotion.matches||document.querySelector('[data-aspect].on'))return
 const frame=driftFrame(s.time,s.eva,innerWidth/innerHeight,innerHeight)
 frame.angle+=2*pi*Math.round((dest.angle-frame.angle)/(2*pi))
 Object.assign(dest,frame)
}
function floatFrame(scene,w,h){
 const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
 const t=scene.time,ar=w/h
 const f=scene.neutral?0:ease((t-1.84)/1.32)*ease((6.21-t)/1.58)
 const m=ar<.81
 let d=scene.eva?278:252
 const full=m?Math.max(477,140/ar/.53):h<753?471:450
 const close=m?Math.max(d*1.1,(scene.eva?89:81)/ar/.53):h<753?d*1.073:d
 return {dist:mix(full,close,f),at:[0,shankRise+mix(82.5,109.7,f),mix(0,12,f)]}
}
// Keep the head and boots clear of the view controls. Solve for distance
// using the two different depths at the hairline and the leading toe.
// A tall phone reserves the space used by the name and gesture buttons.
function standingFrame(scene,w,h){
 const edge=limit(h*.021,6,27)
 const top=$('views').getBoundingClientRect().bottom+edge
 const caption=$('identity').getBoundingClientRect()
 let floor=document.querySelector('.transport').getBoundingClientRect().top
 if(caption.top>h*.6)floor=Math.min(floor,caption.top)
 const f=h/(2*Math.tan(.26))
 const a=h*.5-top,b=floor-edge-h*.5
 const head=14,foot=scene.mode===6?48:24
 const fit=((177+shankRise)*f+a*head+b*foot)/Math.max(h*.26,a+b)
 const dist=Math.max(fit,404,scene.mode===6?(scene.source?225:98)*f/w:78*f/w)
 const y=87.5+shankRise*.5+(b*(dist-foot)-a*(dist-head))*.5/f
 return {dist,at:[0,y,0]}
}
// The reference plate uses the same camera position on every display.
// Expand the film gate and shift its centre to fit the transport and title.
// Orbit distance stays invariant, so a phone sees the same perspective.
function plateFrame(w,h){
 const boundary=Math.max($('views').getBoundingClientRect().bottom,$('lipTools').getBoundingClientRect().bottom,$('handTools').getBoundingClientRect().bottom)+limit(h*.018,6,22)
 const title=$('identity').getBoundingClientRect()
 let base=document.querySelector('.transport').getBoundingClientRect().top-limit(h*.023,9,29)
 if(title.top>h*.55)base=Math.min(base,title.top-10)
 if(closePlate){
   const {at,dist,span,width}=closePlate
   const usable=Math.max(h*.48,base-boundary)
   const height=h*Math.max(span/usable,width/(w*.89))
   return {at:[...at],dist,fov:2*Math.atan(.5*height/dist),gate:1-(base+boundary)/h+(closePlate.offset||0)/height}
 }
 const scale=Math.min(w/447,Math.max(h*.35,base-boundary)/1028)
 const v=(base+boundary)*.5-36*scale
 const height=(175+shankRise)/177.24
 return {dist:535.75419*height,at:[0,92.88088*height,0],fov:2*Math.atan(Math.tan(.18)*h/(1080*scale)),gate:1-2*v/h}
}
function platePose(which=2,snap=false){
 studyRest(false);cropHair(true);clearFace()
 s.mode=0;s.directed=false;s.study=true;s.reseed=true
 s.time=s.clock=1.59;playing(false);mark('clip',0)
 $('stableRow').hidden=true
 lights(0);$('exposure').value='0';physics()
 aspect(which,snap);scrub()
}
function detailPose(region,snap=false,holdFrame=false){
 if(region==='dial'){instrumentCamera();return}
 const choice=closePlates[region]
 if(choice.pilot && s.eva)suit(0)
 if(s.guides && choice.dist<200)guides(false)
 if(choice.lip){
   if(!holdFrame){
     platePose(2,true)
     s.neutral=$('neutral').checked=true
     s.time=s.clock=0;scrub()
   }
   if(s.follow!=='mouth')view(1,true,!holdFrame)
   turn(false);manual=detailView=false
   s.study=false;s.follow='mouth';s.dolly=0
   document.body.classList.add('mouth')
   $('lipTools').hidden=false
 }else platePose(2,snap)
 if(region==='headshot'){
   cropHair(false)
   for(const [part,value] of [['smile',.20],['squint',.07]]){
     const el=document.querySelector('[data-muscle="'+part+'"]')
     el.value=value;muscle(el)
   }
   $('exposure').value='-.05'
 }else if(region==='scale')$('exposure').value='.05'
 closePlate=choice
 document.body.classList.toggle('isolated',choice!==closePlates.scale)
 if(!choice.lip&&choice.rest){
   s.neutral=$('neutral').checked=true
   s.time=s.clock=0;scrub()
 }
 const {angle,pitch,key}=closePlate
 const bearing=angle+Math.round((s.angle-angle)/(2*pi))*2*pi
 Object.assign(dest,plateFrame(innerWidth,innerHeight),{angle:bearing,pitch})
 if(!keySweep&&(!holdFrame||s.autoKey)){
   $('angle').value=key??(Math.round(angle*180/pi)-45)
   adjust();s.autoKey=true
 }
 mark('aspect',-1);mark('view',-1);mark('study',region);mark('detail',region)
 dirty=true
 if(snap)Object.assign(s,dest)
}
const jointViews={
 hand:{key:'hR',clip:0,time:1.59},
 elbow:{key:'eR',clip:2,time:1.6},
 bend:{key:'kR',clip:0,time:0,pose:{legXR:19,legYR:58,legZR:12}},
 knee:{key:'kR',clip:4,time:3.2}
}
const relaxedHand=-.03
function inspectJoint(name,side='R',curl=relaxedHand,back=name==='hand',pinch=false,focus=null,offsets=[],digit=-1){
 const shot=jointViews[name]
 const hand=name==='hand',key=hand?'h'+side:shot.key
 const pose=hand?{
   ['armX'+side]:side==='R'?27:-27,['armY'+side]:side==='R'?28:29,
   ['armZ'+side]:24,['curl'+side]:curl,['pinch'+side]:+pinch
 }:shot.pose
 if(hand)digitControls.forEach((k,i)=>pose[k+side]=offsets[i]||0)
 studyRest(false);clearFace();steady(false);clip(shot.clip);playing(false)
 view(2,true);cropHair(true)
 s.time=s.clock=shot.time
 if(pose){
   touch.anchor={...pose}
   Object.assign(touch.value,pose);Object.assign(touch.target,pose)
 }
 $('handTools').hidden=!hand
 if(hand)$('lipTools').hidden=true
 document.body.classList.add('isolated')
 s.follow='joint';s.jointKey=key;s.posedJoint=!!pose
 lights(0)
 s.handFocus=hand?focus:null
 frameJoint(hand&&back,true,false,digit)
 mark('joint',name);mark('view',-1);panel();scrub();hint();dirty=true
}
// In a full-hand view, the selector changes the range control without
// moving the camera. In close-up, follow the newly selected distal bone.
const fingerNames=['index finger','middle finger','ring finger','little finger','thumb']
const tips=[
 {index:5,x:21,y:65.79,z:5.59},{index:8,x:21,y:65.38,z:3.72},
 {index:11,x:21,y:66.38,z:1.61},{index:14,x:21,y:68.55,z:-.51},
 {index:16,x:20.49,y:71.51,z:7.81}
]
let bendOrigin
function chooseDigit(digit){
 bendOrigin=null
 const side=s.jointKey[1]
 touch.solo=digit<0?null:{digit,side,key:digitControls[digit]+side,name:fingerNames[digit]}
 $('digitChoice').value=digit
 $('digitName').textContent=digit<0?'All':$('digitChoice').selectedOptions[0].textContent
 $('digitTool').hidden=s.handPinch
 dirty=true
}
$('digitChoice').onchange=e=>{
 const digit=+e.target.value
 if(s.handFocus){
   s.handFocus=tips[digit]||null
   frameJoint(s.handBack,false,true,digit)
 }else chooseDigit(digit)
 hint()
}
// Flip the camera about the posed hand. Re-entering the clip would
// erase an in-progress grip, wrist adjustment or custom light.
function frameJoint(back,snap=false,keepBearing=false,digit=touch.solo?.digit??-1){
 const key=s.jointKey,hand=key.startsWith('h')
 const {bones,body}=rig(s.time,s.mode,touch,s.expression,s.eva,s.presence,s.walk)
 s.handPinch=hand&&!!touch.target['pinch'+key[1]]
 const index=s.handFocus?.index
 if(hand)chooseDigit(s.handPinch?-1:index>=3?Math.floor((index-3)/3):digit)
 const {at,angle,pitch}=jointFrame(bones,body,key,0,back,s.handPinch,s.handFocus)
 const span=back?13.1:hand?16.6:key==='eR'?26:35
 closePlate=s.handFocus?{at,dist:57,span:4.1,width:5.4}:{at,dist:hand?57:92,span,width:back?16.9:hand?19.25:span}
 if(s.jointAim&&!snap)s.at=s.jointAim
 s.handBack=back;s.jointBase=at;s.jointAim=null
 if(hand){
   $('flipHand').textContent=back?(s.handPinch?'Tips':'Palm'):'Back'
   $('flipHand').title=back?(s.handPinch?'Show fingertip contact':'Show palm'):'Show back of hand'
 }
 const bearing=snap?angle:angle+2*pi*Math.round((s.angle-angle)/(2*pi))
 Object.assign(dest,plateFrame(innerWidth,innerHeight))
 if(!keepBearing)Object.assign(dest,{angle:bearing,pitch})
 if(snap||noMotion.matches)Object.assign(s,dest)
 if(!keepBearing&&(snap||s.autoKey)){
   $('angle').value=Math.round((angle-.693)*180/pi);adjust();s.autoKey=true
 }
 manual=false;dirty=true
}
function leaveJoint(){
 if(s.follow!=='joint')return
 if(s.jointAim)s.at=s.jointAim
 if(s.posedJoint&&!touch.hold)touch.reset()
 touch.anchor=null;touch.solo=null
 if(!$('handTools').hidden){
   $('handTools').hidden=true
   $('lipTools').hidden=!comparison
 }
 s.posedJoint=false;s.handFocus=null;mark('joint',-1)
}
function setGrip(curl,pinch=s.handPinch){
 const side=s.jointKey[1],pose={['curl'+side]:curl,['pinch'+side]:+pinch}
 for(const k of digitControls)pose[k+side]=0
 Object.assign(touch.target,pose)
 if(touch.anchor)Object.assign(touch.anchor,pose)
 if(pinch!==s.handPinch){
   // Changing the contact brings it into view. Moving the slider afterwards
   // preserves any orbit, zoom, or lighting adjustment.
   s.handFocus=null;turn(false);frameJoint(false,false,false,-1);hint()
 }else if(!s.handFocus&&touch.solo){chooseDigit(-1);hint()}
 dirty=true
}
function gripDisplay(){
 const input=$('fingerCurl'),side=s.jointKey[1],solo=touch.solo
 const v=touch.target['curl'+side]+(solo?touch.target[solo.key]:0)
 const custom=digitControls.some(k=>Math.abs(touch.target[k+side])>.0005)
 const key=v.toFixed(3)+(s.handPinch?'p':'g')+(solo?.key||'')+custom
 if(input.dataset.curlValue===key)return
 input.dataset.curlValue=key
 input.value=v;updateRange(input)
 input.title=solo?'Bend '+solo.name:s.handPinch?'Pinch closure':'Finger curl'
 input.setAttribute('aria-label',input.title)
 input.setAttribute('aria-valuetext',Math.round((v+.21)/1.15*100)+(s.handPinch?'% pinched':'% closed'))
 for(const el of all('[data-curl]')){
   const open=+el.dataset.curl<0
   el.setAttribute('aria-pressed',!custom&&(open?v<=-.209:el.id==='pinch'?s.handPinch&&v>-.209:!s.handPinch&&v>=.939))
 }
}
// Scrub the whole grip against the pose at pointer-down. Opening and
// closing partway in one stroke should bring a custom pose back intact.
const fingerRange=$('fingerCurl')
fingerRange.onpointerdown=()=>{bendOrigin={...touch.target}}
fingerRange.onpointerup=fingerRange.onpointercancel=fingerRange.onchange=fingerRange.onblur=()=>{bendOrigin=null}
fingerRange.oninput=e=>{touch.bend(s.jointKey[1],+e.target.value,bendOrigin||touch.target);dirty=true}
all('[data-curl]').forEach(el=>el.onclick=()=>setGrip(+el.dataset.curl,+el.dataset.curl<0?s.handPinch:el.id==='pinch'))
$('flipHand').onclick=()=>{turn(false);frameJoint(!s.handBack)}
$('swapHand').onclick=()=>{
 const side=s.jointKey[1]
 inspectJoint('hand',side==='R'?'L':'R',touch.target['curl'+side],s.handBack,
   s.handPinch,s.handFocus,digitControls.map(k=>touch.target[k+side]),touch.solo?.digit)
}
function traceLips(enabled){
 s.lipGuide=enabled
 $('lipTrace').setAttribute('aria-pressed',enabled)
 dirty=true
}
$('lipTrace').onclick=()=>traceLips(!s.lipGuide)
$('lipSweep').onclick=()=>lightSweep(!keySweep)
function profileShape(next){
 s.originalProfile=next===0
 mark('shape',next)
 dirty=true
}
all('[data-shape]').forEach(button=>button.onclick=()=>profileShape(+button.dataset.shape))
all('[data-study]').forEach(button=>button.onclick=()=>{panel();detailPose(button.dataset.study,true,true)})
function irisMode(glare){
 s.glare=glare
 $('cutGlare').setAttribute('aria-pressed',glare===1)
 $('showDepth').setAttribute('aria-pressed',glare===2)
 $('showShade').setAttribute('aria-pressed',glare===3)
 dirty=true
}
$('cutGlare').onclick=()=>irisMode(s.glare===1?0:1)
$('showDepth').onclick=()=>irisMode(s.glare===2?0:2)
$('showShade').onclick=()=>irisMode(s.glare===3?0:3)
function lidStop(percent){
 $('lid').value=percent
 s.lid=+$('lid').value*.01
 $('lidPct').value=s.lid?$('lid').value+'%':'Auto'
 updateRange($('lid'));dirty=true
}
$('lid').oninput=()=>lidStop($('lid').value)
function setPupil(auto){
 const size=+$('diameter').value
 s.fixedPupil=auto?null:size/11.61
 $('pupilAuto').checked=auto
 $('pupilMM').value=auto?'Auto':size.toFixed(1)+' mm'
 updateRange($('diameter'));dirty=true
}
$('diameter').oninput=()=>setPupil(false)
$('pupilAuto').onchange=()=>setPupil($('pupilAuto').checked)
let irisClose=false,eyeSide=1,keySweep=null,detailView=false
function lightSweep(enabled){
 if(enabled){
   const start=s.light
   keySweep={start,phase:Math.asin(limit(start/1.39,-1,1)),time:0}
 }else if(keySweep){
   s.light=keySweep.start
   $('angle').value=Math.round(s.light*180/pi)
   $('degrees').value=$('angle').value+'°'
   updateRange($('angle'));keySweep=null
 }
 $('sweepKey').setAttribute('aria-pressed',enabled)
 $('lipSweep').setAttribute('aria-pressed',enabled)
 dirty=true
}
// Turn about the optical pole in head coordinates, including during a
// nod. At profile, shift the focal point towards the iris behind the cap.
function pupilBearing(a){
 return eyeSide*(a-2*pi*Math.round(a/(2*pi)))
}
function syncProfile(){
 const pair=s.follow==='pair'
 if($('bothEyes').getAttribute('aria-pressed')!==String(pair))$('bothEyes').setAttribute('aria-pressed',pair)
 const side=current===4&&irisClose&&pupilBearing(dest.angle)>1.065&&dest.dist<18
 const over=current===4&&dest.pitch>.553&&dest.dist<18
 if($('upperView').getAttribute('aria-pressed')!==String(over))$('upperView').setAttribute('aria-pressed',over)
 const button=$('cornea')
 if(button.getAttribute('aria-pressed')!==String(side))button.setAttribute('aria-pressed',side)
}
function eyeProfile(enabled,snap=false){
 const angle=(enabled?1.391:.018)*eyeSide
 if(enabled)irisClose=true
 view(4,false,true)
 dest.angle=angle+2*pi*Math.round((s.angle-angle)/(2*pi))
 dest.pitch=enabled?.023:.01
 if(enabled){
   dest.at[2]=7.427
   dest.at[1]+=.014
   dest.dist=Math.max(6.92,4.91*innerHeight/innerWidth)
   dest.fov=.313
 }
 if(snap)Object.assign(s,dest)
 syncProfile()
}
$('cornea').onclick=()=>eyeProfile($('cornea').getAttribute('aria-pressed')!=='true')
// A wider field than Cornea, registered to the same eye. Keep the
// distance constant on a phone so the shape of the fold is comparable.
function lidView(kind='above',snap=false){
 irisClose=false
 view(4,false,true)
 const side=kind==='side',over=kind==='above'
 const a=side?1.421:over?.184:.069
 const angle=a*eyeSide+2*pi*Math.round((s.angle-a*eyeSide)/(2*pi))
 const pitch=side?.029:over?.789:.056
 const dist=over?14.31:11.56
 const width=innerWidth/innerHeight
 const factor=limit(1.1/width,1.,2.68)
 const fov=2*Math.atan(Math.tan((over?.302:.336)*.5)*factor)
 Object.assign(dest,{angle,pitch,dist,fov,at:[eyeSide*3.484,160.937+shankRise,7.268]})
 if(snap)Object.assign(s,dest)
 syncProfile()
}
$('upperView').onclick=()=>lidView($('upperView').getAttribute('aria-pressed')==='true'?'front':'above')
// Hold the same two-eye silhouette through a nod. Zoom by changing
// the field of view in this camera so the nose does not foreshorten.
function pairFrame(){
 // Reserve the temple-side lash tips as well as the eye itself.
 // Phones need a little extra room to the left of the tool strip.
 const rail=$('tools').getBoundingClientRect().left
 const w=innerWidth,h=innerHeight
 const scale=Math.max(6.65/h,12.07/w,10.42/Math.max(.6*w,rail-18))
 const shift=Math.max(0,5.21-(rail-9-.5*w)*scale)
 const dist=94
 return {at:[shift,160.855+shankRise,7.49],dist,fov:2*Math.atan(.5*scale*h/dist),gate:0}
}
function bothEyes(snap=false){
 irisClose=false
 view(4,false,true)
 s.follow='pair'
 Object.assign(dest,pairFrame(),{angle:2*pi*Math.round(s.angle/(2*pi)),pitch:0})
 if(snap)Object.assign(s,dest)
 syncProfile()
}
$('bothEyes').onclick=()=>s.follow==='pair'?view(4,false,true):bothEyes()
function studyEye(close=irisClose,swap=false){
 if(s.follow==='pair'){
   if(swap)eyeSide=-eyeSide
   irisClose=close
   view(4,false,true)
   return
 }
 const old=dest,wasDetail=detailView,side=pupilBearing(dest.angle)>1.065
 if(swap)eyeSide=-eyeSide
 irisClose=close
 view(4,false,true)
 if(swap){
   dest.fov=old.fov;dest.dist=old.dist
   // Mirror the inspection angle and the local offset as a pair.
   // Two switches return to the same crevice, including at profile.
   dest.angle=4*pi*Math.round(old.angle/(2*pi))-old.angle
   dest.pitch=old.pitch
   if(old.dist<19)dest.at=[-old.at[0],old.at[1],old.at[2]]
   detailView=wasDetail;manual=wasDetail
 }else{
   dest.angle=old.angle;dest.pitch=old.pitch
   if(side)dest.at[2]=7.427
 }
 syncProfile()
}
$('zoomIris').onclick=()=>studyEye(!irisClose)
$('swapEye').onclick=()=>studyEye(irisClose,true)
$('sweepKey').onclick=()=>lightSweep(!keySweep)
// Side light, body pitch and the direction of the glance differ by
// take. For a close view, keep the cheek nearest the action visible.
const reactionLens={
 1:[.205,.031,59],2:[-.08,.038,56],3:[.157,-.151,56],
 4:[.129,.075,56],5:[-.082,.016,56],6:[.135,.03,56],
 8:[.137,-.034,56],9:[.118,-.258,59]
}
function view(i,snap=false,keepCrop=false){
 document.body.dataset.camera=i
 if(!keepCrop){
   if(!$('lipTools').hidden&&!comparison&&i!==4){
     $('lipTools').hidden=true
     if(s.lipGuide)traceLips(false)
   }
   document.body.classList.remove('isolated')
 }
 leaveJoint()
 if(i===4&&s.lipGuide)traceLips(false)
 if(!keepCrop&&autoPinned&&i!==4&&!(i===3&&s.study))cropHair(false)
 if(i!==4){lightSweep(false);irisMode(0);setPupil(true);lidStop(0)}
 detailView=false
 if(!keepCrop){irisClose=false;eyeSide=1}
 $('zoomIris').setAttribute('aria-pressed',irisClose)
 if(!keepCrop||i!==current){closePlate=null;jawCamera=null;mark('study',-1);mark('detail',-1)}
 document.body.classList.remove('mouth')
 if(i!==3||s.mode!==0)s.study=false
 if(i!==3&&s.autoKey&&document.querySelector('[data-light="0"]')?.classList.contains('on')){
   $('angle').value=-40;adjust()
 }
 if(i!==3&&s.guides)guides(false)
 mark('aspect',-1)
 current=i;s.follow=i;s.framed=false;document.body.classList.toggle('macro',i===4);manual=false;turn(false)
 let mobile=innerWidth/innerHeight<.81,ar=innerWidth/innerHeight
 let layouts=[[-.205,.036,[0,152.55,0],106],[.026,.022,[0,160.49,5.48],57],[.33,.01,[0,118,0],235],[.334,.013,[0,87,0],445],[.018,.01,[3.01,160.91,7.76],10.4]]
 if(s.mode===6&&i==3)layouts[3]=[.258,.017,[0,86,0],456]
 if(s.mode==2&&i==2)layouts[2]=[.01,0,[5,136,0],186]
 if(s.mode==3&&i==2)layouts[2]=[.59,.09,[8,134,0],183]
 if(s.mode===9&&i===2)layouts[2]=[mobile?.334:.678,.109,[0,137.01,8],163]
 if(s.mode===8)layouts[0]=[.54,.012,[2.3,151.62,2],108]
 const lens=reactionLens[s.mode]
 if(lens)layouts[1]=[lens[0],lens[1],s.mode===4?[0,160.2,5.2]:[0,159.12,5],lens[2]]
 if(s.mode===5)layouts[0]=[-.20,-.042,[0,158.61,2.66],78]
 let [angle,pitch,at,dist]=layouts[i]
 if(i!==3)at[1]+=shankRise
 s.directed=s.mode===5&&i===0
 if(snap)s.dolly=+s.directed
 if(s.mode==4&&i==3){angle=s.expression.stable?1.35:.46;dist=461;at=[0,94+shankRise*.5,0]}
 if(mobile&&i!==4){
 dist=Math.max(dist*1.07,[s.mode==5?29:32,19,74,s.mode==4?147:67,4.75][i]/ar/.53)
 at[1]+=i==3?0:1.2
 }
 if(i===2&&s.mode===2&&ar<1.16){
   // Keep the elbow and the bulk of the pressure sleeve inside the
   // frame and to the left of the tool rail. Use the whole gesture's
   // span, so the camera stays still while the arm rises and drops.
   const narrow=limit((1.16-ar)/.31,0,1)
   at[0]+=9.7*narrow
   at[1]-=narrow*limit((1-ar)*27,0,16)
   dist=Math.max(dist,(91+8*narrow)/(ar*.53))
 }
 if(i===3&&s.mode!==4){
   const frame=standingFrame(s,innerWidth,innerHeight)
   at=frame.at;dist=frame.dist
 }
 angle+=Math.round((s.angle-angle)/2/pi)*2*pi
 dest={angle,pitch,at,dist,fov:s.directed?.45:i===1&&lens ? .527 : .52,gate:0}
 if(i===4){
   // Keep the chosen iris visible on portrait screens. The aim point
   // follows the head in local space, even through an animated turn.
   dest.angle=eyeSide*.018+Math.round(s.angle/(2*pi))*2*pi
   dest.at=eyeAnchor()
   dest.fov=irisClose?.404:.52
   dest.dist=irisClose?Math.max(4.39,4.74/ar):Math.max(10.4,8.36/ar)
 }
 if(s.study)Object.assign(dest,plateFrame(innerWidth,innerHeight),{pitch:platePitch})
 if(s.mode===4&&i===3)followTurn()
 if(snap)Object.assign(s,dest)
 mark('view',closePlate?-1:i);syncProfile();hint();dirty=true
}
const duration=()=>s.mode===5?16:8
// The small stance cycle runs underneath the longer sequence of looks.
// Display the sequence you can see. Inspection plates keep their own clock.
const inSequence=()=>s.mode===0&&!!s.presence
function scrub(){
 const span=inSequence()?idleSpan:duration()
 const pos=inSequence()?idleTime%idleSpan:s.time
 const v=$('scrub')
 if(+v.max!==1000*span)v.max=span*1000
 v.value=Math.round(pos*1000);updateRange(v)
 const stamp=t=>'00:'+String(Math.floor(t)).padStart(2,'0')
 const label=stamp(pos)+' <span>/ '+stamp(span)+'</span>'
 if($('time').innerHTML!==label)$('time').innerHTML=label
 v.setAttribute('aria-valuetext',pos.toFixed(1)+' of '+span+' seconds')
}
function updateRange(el){el.style.setProperty('--value',100*(el.value-el.min)/(el.max-el.min)+'%')}
function playing(b){if(b&&autoPinned&&s.follow!=='ear'&&s.follow!=='mouth'&&current!==4&&!s.study)cropHair(false);if(b&&s.neutral){s.neutral=$('neutral').checked=false;s.reseed=true}if(b!==play)touch.leave();if(b)mark('lippose',null);play=b;icon($('play'),play?'pause':'play');$('play').setAttribute('aria-label',play?'Pause':'Play')}
function instrumentCamera(){
 panel()
 studyRest(false)
 clip(9);playing(false);view(2,true)
 s.time=s.clock=2.778
 document.body.classList.add('isolated')
 s.follow='dial'
 turn(false);manual=false
 mark('view',-1);mark('detail','dial')
 dest={angle:1.01,pitch:.228,at:[0,0,0],dist:16.8,fov:dialFov(),gate:0}
 Object.assign(s,dest)
 scrub()
}
function dialFov(){
 return 2*Math.atan(Math.max(12.5,6.8*innerHeight/innerWidth)/33.6)
}
function clip(i,version,source=false){
 panel()
 if(i===6)strideView.select(version,source)
 mark('lippose',null)
 s.study=false
 if(s.autoKey&&document.querySelector('[data-light="0"]')?.classList.contains('on')){$('angle').value=-40;adjust()}
 const leaving=s.mode
 idleTime=0;s.presence=null;returned=false;moments.reset(s)
 if(autoPinned&&i!==8)cropHair(false)
 touch.reset();s.reseed=true;s.mode=i;s.time=0;mark('clip',i);playing(true)
 if(i===5)lights(3)
 if(i===6||((leaving===8||leaving===5)&&i!==5))lights(0)
 if(i===8){
   cropHair(false);s.tucked=null
   lights(0);$('angle').value=8;adjust()
 }
 if(leaving===8&&i!==8)s.tucked=null
 $('stableRow').hidden=i!==4
 physics()
 view(i==5||i==8?0:i==4||i==6?3:i>1?2:0);scrub()
}
function wink(snap=false,age=0){
 panel()
 if(s.mode!==0||s.study||s.neutral||s.expression.brushTime!=null)clip(0)
 playing(true);clearFace();surface(0);view(1,snap)
 moments.wink(s,age)
 dirty=true
}
$('wink').onclick=()=>wink()
function lights(i){
 if(keySweep)lightSweep(false)
 let [a,ev,c]=[[-40,-.08,0],[117,-.28,.28],[82,-.1,.86],[-41,0,.06]][i]
 s.film=+(i===3);$('lens').value=i===3?.74:0;setLens()
 $('angle').value=a;$('exposure').value=ev;s.cool=c;adjust();mark('light',i)
}
function setLens(){
 s.aperture=+$('lens').value
 updateRange($('lens'));$('lensValue').value=Math.round(100*s.aperture)+'%';dirty=true
}
$('lens').oninput=setLens
function muscle(el){
 mark('lippose',null)
 let k=el.dataset.muscle
 s.expression[k]=+el.value;$(k+'Amount').value=Math.round(100*el.value)+'%'
 updateRange(el);dirty=true
}
function clearFace(){
 for(let el of all('[data-muscle]')){el.value=0;muscle(el)}
}
// Repeatable poses use the same two controls as a manual edit. Holding
// the skull neutral keeps the photographic border in the same framing.
const mouthPoses={rest:[0,0],warm:[.47,0],grin:[.86,0],parted:[0,.22]}
function mouthPose(name){
 if(!Object.hasOwn(mouthPoses,name))return
 studyRest(true);clearFace()
 for(const [i,part] of ['smile','jaw'].entries()){
   const el=document.querySelector('[data-muscle="'+part+'"]')
   el.value=mouthPoses[name][i];muscle(el)
 }
 mark('lippose',name)
}
all('[data-lippose]').forEach(button=>button.onclick=()=>{mouthPose(button.dataset.lippose);panel()})
for(let el of all('[data-muscle]'))el.oninput=()=>muscle(el)
$('clearface').onclick=clearFace
// Two repeatable close-ups share a lens with the interactive camera.
// Frame the jaw from chin height, where its return to the neck reads
// clearly in the silhouette. A neutral pose releases on Play.
function jawFrame(index){
 const narrow=limit((1.12-innerWidth/innerHeight)*2,0,1)
 const at=index<0?[1.57+1.26*narrow,154.813+shankRise+1.65*narrow,1.33]:
   [0,153.18+shankRise+2.91*narrow,1.75-.958*narrow]
 return {at,dist:Math.max(65,innerHeight/innerWidth*(index===0?48:61))}
}
function earFrame(){
 const t=$('views').getBoundingClientRect().bottom
 let b=document.querySelector('.transport').getBoundingClientRect().top
 const title=$('identity').getBoundingClientRect()
 if(title.top>innerHeight*.56)b=Math.min(b,title.top)
 const h=Math.max(innerHeight*.47,b-t)
 const span=Math.max(8.28*innerHeight/h,5.79*innerHeight/innerWidth)
 return {fov:2*Math.atan(span/(2*19.3)),gate:1-(b+t)/innerHeight}
}
function earStudy(side=-1,snap=false,keepPose=false){
 resumeInspection=play&&keepPose
 if(!keepPose){
   clip(0);studyRest(true);lights(0)
 }
 view(1,snap);playing(false);cropHair(true)
 if(!keepPose){$('angle').value=side*45;adjust()}
 const angle=1.582*side
 const turn=angle+2*pi*Math.round((s.angle-angle)/(2*pi))
 document.body.classList.add('isolated')
 s.follow='ear';s.ear=side
 Object.assign(dest,earFrame(),{angle:turn,pitch:.022,at:[side*7.26,158.59+shankRise,.55],dist:19.3})
 if(snap)Object.assign(s,dest)
 hint()
}
$('showEar').onclick=()=>{panel();earStudy()}
function expressionStudy(shot,snap=false,angle=''){
 const jaw=shot==='jaw'
 clearFace();clip(jaw?1:5);playing(false);lights(0);view(1,snap)
 s.time=s.clock=jaw?1.30:10.92
 if(jaw){
   cropHair(true)
   const index=['front','three','side','back'].indexOf(angle)
   if(index>=0)studyRest(true)
   const yaw=index<0?-.3:[0,-.802,-1.566,Math.PI][index]
   const turn=yaw+Math.round((s.angle-yaw)/(2*pi))*2*pi
   jawCamera=index
   Object.assign(dest,jawFrame(index),{angle:turn,pitch:-.011})
   $('angle').value=Math.round((yaw*180/pi+495)%360-180);adjust();s.autoKey=true
   s.follow=null
   if(snap)Object.assign(s,dest)
 }
 scrub()
}
$('showSmile').onclick=()=>{panel();expressionStudy('smile')}
$('showJaw').onclick=()=>{panel();expressionStudy('jaw')}
function adjust(){
 s.autoKey=false
 for(let id of ['angle','exposure'])updateRange($(id))
 s.light=$('angle').value*pi/180;s.exposure=2**Number($('exposure').value)
 $('degrees').value=$('angle').value+'°';$('ev').value=Number($('exposure').value).toFixed(2)+' EV';dirty=true
}
function groom(i){
 if(i!==2)s.loose=i===1
 ear(null);cropHair(i===2,false)
}
function suit(i){
 s.eva=!!i;mark('suit',i);s.reseed=true;dirty=true
}
function surface(i){
 s.material=i;mark('material',i)
 $('strainKey').hidden=i!==3
 $('cue').hidden=true;probe=null
 hint()
 dirty=true
}
// Reserve just the space occupied by an open control. This is a display
// offset in clip coordinates. Orbit, the saved composition and guides
// use the original camera, and the picking ray receives the same offset.
let drawer
const noMotion=matchMedia('(prefers-reduced-motion: reduce)')
const drawerSizer=new ResizeObserver(measureDrawer)
function measureDrawer(){
 const visible=document.querySelector('aside:not([hidden])')
 drawer=visible?{name:visible.id,...boxFor(visible)}:null
 dirty=true
}
function boxFor(el){
 const {left,right,top,bottom}=el.getBoundingClientRect()
 return {left,right,top,bottom}
}
function makeRoom(dt){
 const sourceOffset=strideView.offset()
 if(!drawer&&!s.drawerX&&!s.drawerY&&!sourceOffset)return
 let x=sourceOffset,y=0
 if(drawer&&!s.guides){
   const w=innerWidth,h=innerHeight
   const below=Math.abs(drawer.left+drawer.right-w)<3
   if(below){
     if(current===1||current===4||s.follow==='mouth'||s.follow==='ear'){
       // At face scale keep the lower lip above the slider the user
       // is moving. At eye scale preserve the pair and the brow line.
       const target=current===4?.56:s.follow==='mouth'?.618:.785
       y=limit((target-drawer.top/h)*2,0,.46)
     }else if(current===0)y=limit((.613-drawer.top/h)*2,0,.365)
   }else{
     const left=drawer.name==='reel'
     const available=left?w-drawer.right:drawer.left
     const radius=(current===1?.33:current===4?.38:current===3?.204:.25)*h
     const need=(w*.5+radius-available)/w
     x=(left?1:-1)*limit(need*2,0,(w-available)/w)
   }
 }
 const k=noMotion.matches||!dt?1:1-Math.exp(-18*dt)
 for(const [key,value] of [['drawerX',x],['drawerY',y]]){
   const target=mix(s[key]||0,value,k)
   s[key]=Math.abs(target-value)<.0001?value:target
 }
}
for(const p of all('aside'))drawerSizer.observe(p)
function panel(name){
 const divisionWithFocus=document.activeElement?.closest('aside')
 const old=document.querySelector('aside:not([hidden])')
 const next=name&&old?.id!==name?$(name):null
 if(old)old.hidden=true
 if(next){
   next.hidden=false
   next.scrollTop=0
   if(next.id!=='reel'&&next!==divisionWithFocus&&document.activeElement?.matches(':focus-visible'))next.querySelector('button').focus({preventScroll:true})
 }
 document.body.classList.toggle('panelOpen',!!next)
 measureDrawer()
 mark('panel',next?.id)
 $('browse').setAttribute('aria-expanded',next===$('reel'))
 if(old&&!next&&old===divisionWithFocus){
   const trigger=old.id==='reel'?$('browse'):document.querySelector('[data-panel="'+old.id+'"]')
   trigger?.focus({preventScroll:true})
 }
}
function hide(){document.body.classList.toggle('clean');panel()}
function studyRest(value){
 touch.reset();s.neutral=$('neutral').checked=value
 strideView.sync()
 s.presence=null;idleTime=0;moments.reset(s)
 if(value){if(s.study){s.study=false;view(3)}playing(false);s.time=0;s.directed=false;s.dolly=0;scrub()}
 s.reseed=true;dirty=true
}
let autoPinned=false
function cropHair(crop,temporary=true){
 autoPinned=crop&&temporary
 mark('groom',crop?2:+!!s.loose)
 touch.end();s.crop=crop;$('tucked').disabled=crop;$('lengths').checked=crop;s.reseed=true;dirty=true
}
$('neutral').onchange=()=>studyRest($('neutral').checked)
$('lengths').onchange=()=>cropHair($('lengths').checked,false)
function steady(locked){
 $('stable').checked=!!locked;s.expression.stable=+locked
 s.reseed=true;dirty=true
 if(s.mode===4&&current===3)view(3)
}
$('stable').onchange=()=>steady($('stable').checked)
function ear(set){
 s.tucked=set;dirty=true
}
function hairChange(value){
 ear(value)
 if(play&&$('respond').checked)noticeHair(s,value?'tuck':'free')
}
$('tucked').onchange=()=>hairChange($('tucked').checked)
touch.onTuck=value=>{hairChange(value);toast(value?'Hair tucked':'Hair released')}
function reset(){
 irisMode(0);setPupil(true);lidStop(0)
 s.study=false;guides(false)
 studyRest(false);cropHair(false);ear(null);steady(false)
 touch.reset();s.reseed=true;$('gravity').value=1;$('wind').value=.13
 $('breeze').checked=!noMotion.matches
 clearFace();physics();view(current);lights(s.mode===5?3:0);surface(0);panel()
}
function physics(){
 s.wind=+$('wind').value;s.gravity=+$('gravity').value
 $('windValue').value=Math.round(s.wind*100)+'%'
 $('gravity').disabled=s.mode===4
 $('gravityValue').value=s.mode===4?'Free fall':s.gravity.toFixed(2)+' g'
 updateRange($('wind'));updateRange($('gravity'));dirty=true
}
function interact(){
 dirty=true;touch.enabled=!touch.enabled;$('mode').classList.toggle('on',touch.enabled);$('mode').setAttribute('aria-pressed',touch.enabled)
 $('mode').querySelector('span').textContent=touch.enabled?'Pose':'Orbit'
 hint()
 if(!touch.enabled)touch.end()
}
let gustIndex=0
function gust(){
 const sign=(s.wind<0?-1:1)*(gustIndex++%2?-1:1)
 moments.hush(s);touch.gust(sign)
 if(play&&$('respond').checked)noticeHair(s,'gust',-sign,speed)
 $('blow').classList.add('on');setTimeout(()=>$('blow').classList.remove('on'),430);dirty=true
}
$('mode').onclick=interact;$('blow').onclick=gust
$('hold').onchange=()=>{touch.hold=$('hold').checked;if(!touch.hold)touch.reset();dirty=true}
$('track').onchange=()=>touch.follow=$('track').checked
$('respond').onchange=()=>{
 if(!play){
   s.presence=null
   if($('respond').checked)advanceIdle(s,0,idleTime)
   scrub();dirty=true
 }
}
$('release').onclick=()=>{touch.reset();dirty=true}
$('settle').onclick=()=>{ear(null);s.reseed=true;dirty=true}
$('breeze').onchange=()=>{moments.hush(s);dirty=true}
$('wind').oninput=()=>{moments.hush(s);physics()}
$('gravity').oninput=physics
function motion(){turn(!spin)}
for(let [key,fn] of Object.entries({view,clip,suit,groom,aspect,material:surface,light:lights,panel}))all('[data-'+key+']').forEach(el=>el.onclick=()=>fn(key=='panel'?el.dataset[key]:+el.dataset[key]))
all('aside button[title="Close"]').forEach(b=>b.onclick=()=>panel())
$('hide').onclick=$('restore').onclick=hide
$('auto').onclick=motion;$('reset').onclick=reset
$('play').onclick=()=>playing(!play)
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('Full screen is unavailable in this browser')}}
$('speed').onclick=()=>{speed=({1:.5,.5:.25,.25:1.5,1.5:1})[speed];$('speed').textContent=speed+'×';$('speed').classList.toggle('on',speed!=1)}
$('scrub').oninput=e=>{
 playing(false)
 moments.reset(s)
 const jump=+e.target.value/1000
 const seq=inSequence()
 const offset=seq?idleTime%idleSpan:s.time
 if(Math.abs(jump-offset)>.105||s.mode===4)s.reseed=true
 // Preserve the current line of sight and head turn on a frozen clip.
 // Move through its glances, brow shapes and blinks on one timeline.
 if(s.mode===0){
   idleTime=seq?idleTime-offset+Math.min(idleSpan-.0001,jump):jump
   if(seq){
     const p=s.presence
     p.hairCue=null
     p.clock=s.clock=idleTime
     p.noticed=p.recognized==null||p.recognized>idleTime?undefined:idleTime-p.recognized
   }
 }
 s.time=seq?jump%duration():jump;scrub();dirty=true
}
$('angle').oninput=()=>{
   if(keySweep){
     const chosen=$('angle').value
     lightSweep(false);$('angle').value=chosen
   }
   adjust()
 }
 $('exposure').oninput=adjust
function outside(){
 if((s.dolly>0||s.framed)&&(s.follow===0||s.follow===1)&&s.actual){
   Object.assign(s,s.actual)
   dest={...s.actual,fov:s.fov,gate:s.gate}
 }
 s.framed=false;s.directed=false;s.dolly=0;manual=true
 turn(false);mark('study',-1);mark('detail',-1);mark('view',current===4?4:-1);mark('aspect',-1)
 dirty=true
}
function pan(dx,dy){
 if(s.follow==='ear'||s.follow==='mouth'||s.follow==='pair'){const q=touch.eyeOffset(-dx,-dy);if(q)dest.at=dest.at.map((v,i)=>v+q[i]);return}
 if(current===4&&dest.dist<18){const q=touch.eyeOffset(-dx,-dy);if(q)aimAt(q);return}
 let f=dest.dist*2*Math.tan(s.fov/2)/innerHeight,c=Math.cos(dest.angle),a=Math.sin(dest.angle),p=Math.sin(dest.pitch)
 let [x,y,z]=dest.at;dest.at=[x-dx*f*c-dy*f*a*p,y+dy*f*Math.cos(dest.pitch),z+dx*f*a-dy*f*c*p]
}
function zoom(d,x=innerWidth*.5,y=innerHeight*.5){
 if(s.follow==='dial'){dest.fov=limit(dest.fov*d,.107,1.47);return}
 if(s.follow==='ear'||s.follow==='mouth'||s.follow==='pair'){
   // Magnify around the point under the cursor without changing perspective.
   const lip=s.follow==='mouth',pair=s.follow==='pair'
   const h=2*dest.dist*Math.tan(dest.fov*.5)
   const span=limit(h*d,lip?1.14:pair?.88:1.84,Math.max(47,pair?18.2*innerHeight/innerWidth:0))
   const point=lip?closePlate.at:pair?pairFrame().at:[s.ear*7.26,158.59+shankRise,.55]
   const shift=touch.eyeOffset(x-innerWidth*.5,y-innerHeight*(.5-.5*s.gate))
   if(span<h&&shift){
     const bounds=lip?[3.23,2.7,2.82]:pair?[5.25,3.98,2.41]:[.79,3.78,2.62]
     dest.at=dest.at.map((v,i)=>point[i]+limit(v-point[i]+shift[i]*(1-span/h),-bounds[i],bounds[i]))
   }
   if(span>h)dest.at=blend(dest.at,point,limit((span-h)/Math.max(1.,9.6-h),0,1))
   dest.fov=2*Math.atan(span/(2*dest.dist))
   return
 }
 if(current!==4){dest.dist=limit(dest.dist*d,16,740);return}
 const span=2.*Math.tan(dest.fov/2)*dest.dist
 const ar=innerWidth/innerHeight
 const next=limit(span*d,Math.max(.619,.556/ar),371)
 if(next<span&&s.dist<19){
   const shift=touch.eyeOffset(x-innerWidth*.5,y-innerHeight*.5)
   if(shift)aimAt(shift,(span-next)/span)
 }
 const plane=irisClose?.404:.52
 dest.dist=limit(.5*next/Math.tan(plane/2),3.68,740)
 dest.fov=2*Math.atan(.5*next/dest.dist)
 if(next>span){
   if(next>Math.max(1.417,1.31/ar))detailView=false
   const a=1-Math.exp(-1.68*(next-span))
   dest.at=blend(dest.at,eyeAnchor(),a)
 }
}
function eyeAnchor(){return [3.01*eyeSide,160.962+shankRise,7.718]}
function aimAt(shift,weight=1){
 const from=eyeAnchor()
 const range=[.648,.421,.254]
 dest.at=dest.at.map((v,i)=>from[i]+limit(v-from[i]+weight*shift[i],-range[i],range[i]))
}
function orbit(x,y){
 if(current===4&&dest.dist<18){
   const full=2*pi*Math.round(dest.angle/(2*pi))
   dest.angle=full+eyeSide*limit(eyeSide*(dest.angle-full-x*.0038),-.814,1.64)
   dest.pitch=limit(dest.pitch+y*.0038,-.697,1.174)
 }else{dest.angle-=x*.006;dest.pitch=limit(dest.pitch+y*.005,-1.46,1.46)}
}
function hint(){
 const hand=!$('handTools').hidden
 $('inspectTip').textContent=hand?(s.handFocus?'Double-click to return':s.handPinch?'Double-click for finger detail':'Double-click for detail and posing'):'Double-click to inspect'
 if(s.mode===6&&s.walk==='soma'&&!s.neutral){$('tip').textContent='Drag to orbit · Direct transfer';return}
 $('tip').textContent=touch.solo?'Drag to bend the '+touch.solo.name:hand?'Drag fingertips up to close, down to open':s.follow==='joint'?'Scrub or drag to inspect the bend':s.follow==='ear'&&touch.enabled?'Drag hoop to swing':current===4?(touch.enabled?'Drag iris to guide gaze':'Drag to orbit'):!touch.enabled?'Drag to orbit':s.material===3?'Blue compresses · Orange stretches':'Drag hair or pose Mira'
}
let contact=null,tipTimer,probe=null,nextProbe=0
function cue(item,e){
 let box=$('cue');box.hidden=!item||document.body.classList.contains('clean')
 stage.style.cursor=item?'grab':'move'
 if(!box.hidden){
 const fit=s.material===3&&item.area!=null
 box.classList.toggle('fit',fit)
 if(fit)box.style.setProperty('--chip',item.area>1?'#ff783b':item.area< -1?'#44c7ff':'#c9d3dc')
 const finger=!$('handTools').hidden&&item.key.startsWith('curl')
 const detail=finger?(s.handFocus?' · Double-click to return':' · Double-click to zoom'):''
 box.textContent=fit?item.label+' · Area '+(item.area>0?'+':'')+item.area+'%':item.label+detail
 box.style.left=Math.max(8,Math.min(innerWidth-box.offsetWidth-10,e.clientX+19))+'px';box.style.top=Math.max(8,e.clientY-44)+'px'
 clearTimeout(tipTimer)
 if(!fit||!probe)tipTimer=setTimeout(()=>box.hidden=true,1040)
 }
}
stage.onpointerdown=e=>{
 probe=null;$('cue').hidden=true
 panel();if(e.isTrusted)stage.setPointerCapture(e.pointerId);points.set(e.pointerId,[e.clientX,e.clientY]);history=null
 if(points.size===1&&e.button===0&&!e.shiftKey&&!e.altKey){
   contact=s.mode===6&&s.walk==='soma'&&!s.neutral?null:touch.begin(e.clientX,e.clientY)
   if(contact){turn(false);cue(contact,e);stage.style.cursor='grabbing'}
 }else{touch.end();contact=null}
}
stage.onpointerleave=()=>{probe=null;touch.leave();$('cue').hidden=true}
stage.onpointermove=e=>{
 if(!points.has(e.pointerId)){
   if(e.pointerType!=='touch'){
     probe=s.material===3?{clientX:e.clientX,clientY:e.clientY}:null
     cue(s.mode===6&&s.walk==='soma'&&!s.neutral?null:touch.hover(e.clientX,e.clientY),e)
   }
   return
 }
 if(contact&&points.size===1){
   touch.move(e.clientX,e.clientY);$('cue').hidden=true;dirty=true
   points.set(e.pointerId,[e.clientX,e.clientY]);return
 }
 let [x,y]=points.get(e.pointerId),dx=e.clientX-x,dy=e.clientY-y
 points.set(e.pointerId,[e.clientX,e.clientY]);outside()
 if(points.size>=2){
 let [a,b]=[...points.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1])
 if(history&&d>0){zoom(history/d,(a[0]+b[0])/2,(a[1]+b[1])/2);pan(dx/2,dy/2)}history=d
 }else if(e.shiftKey||e.buttons==2||e.buttons==4)pan(dx,dy);else orbit(dx,dy)
}
stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=e=>{if(!points.has(e.pointerId))return;points.delete(e.pointerId);history=null
 if(contact){touch.end();contact=null;stage.style.cursor='grab';$('cue').hidden=true}
}
stage.oncontextmenu=e=>e.preventDefault()
stage.onwheel=e=>{e.preventDefault();outside();zoom(Math.exp(limit(e.deltaY*(e.deltaMode?.045:.0011),-.5,.5)),e.clientX,e.clientY)}
let resumeInspection=false
stage.ondblclick=e=>{
 if(s.follow==='joint'&&!$('handTools').hidden){
   const focus=s.handFocus?null:touch.handPoint(touch.pick(e.clientX,e.clientY),s.jointKey[1])
   if(focus===undefined)return
   outside();s.handFocus=focus
   frameJoint(s.handBack,false,true,-1);hint()
   return
 }
 if(s.follow==='dial'){
   dest.fov=dest.fov<.39?dialFov():.248
   dirty=true
   return
 }
 if(s.follow==='pair'){
   const q=touch.eyeOffset(e.clientX-innerWidth*.5,e.clientY-innerHeight*.5)
   eyeSide=(dest.at[0]+(q?.[0]??0))<0?-1:1
   studyEye(false)
   return
 }
 if(s.follow==='mouth'){
   if(detailView){
     detailView=manual=false
     Object.assign(dest,plateFrame(innerWidth,innerHeight));dirty=true
   }else{
     outside();detailView=true
     zoom(.44,e.clientX,e.clientY)
     toast('Lip detail · Double-click to return')
   }
   return
 }
 if(current===4){
   // Keep the anchor in skull space. A normal double-click would
   // otherwise jump out to the much wider body inspection distance.
   if(detailView){studyEye(true);return}
   const offset=touch.eyeOffset(e.clientX-innerWidth*.5,e.clientY-innerHeight*.5)
   if(!offset)return
   outside();irisClose=detailView=true;s.follow=4
   $('zoomIris').setAttribute('aria-pressed',true)
   aimAt(offset)
   dest.dist=3.68;dest.fov=2*Math.atan(Math.max(.695,.741*innerHeight/innerWidth)/7.36)
   toast('Iris detail · Double-click to return')
   return
 }
 const hit=touch.hover(e.clientX,e.clientY)
 if(s.follow==null||s.follow==='ear'){view(current);playing(resumeInspection);return}
 const side=touch.earSide(hit)
 if(side){earStudy(side,false,true);toast('Ear · Drag hoop to swing');return}
 if(!hit){view(current);return}
 outside();resumeInspection=play;playing(false);leaveJoint();s.follow=null
 // Hold this animation frame and orbit the picked location in world space.
 dest.at=hit.point;dest.dist=limit(64*Math.max(1,innerHeight/innerWidth*.71),38,Math.max(38,s.dist*.55))
 toast('Inspecting · Double-click to return')
}
onkeydown=e=>{
 if(e.target===$('digitChoice')&&e.key.toLowerCase()!=='x')return
 if(failed||!draw||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return
 let key=e.key.toLowerCase()
 if(screening.active){screening.key(e,key);return}
 if(key==='q'){startReel();return}
 if(s.mode===6&&current===3&&!e.target.closest?.('input')&&!e.isComposing)strideView.keypress(key)
 if(key==' '&&!e.target.closest?.('button,input,summary,a')){playing(!play);e.preventDefault()}
 if(key==='w')wink()
 if(key==='[')cycleMotion(-1)
 if(key===']')cycleMotion(1)
 if(key=='h')hide();if(key=='t')motion();if(key=='r')reset();if(key=='f')$('full').click()
 if(key==='p')guides(!s.guides||s.links)
 if(key==='l')guides(!s.links,true)
 if(key=='escape'){panel();document.body.classList.remove('clean')}
 if(key==='x'&&!$('handTools').hidden)$('swapHand').click()
 if(key==='x'&&s.follow==='ear'){
   earStudy(-s.ear,true,true)
   $('angle').value=s.ear*45;adjust()
 }
 if(current===4){
   if(key==='a')$('bothEyes').click()
   if(key==='z')$('zoomIris').click()
   if(key==='b')$('cornea').click()
   if(key==='e')$('upperView').click()
   if(key==='x')$('swapEye').click()
   if(key==='s')$('sweepKey').click()
   if(key==='c')$('cutGlare').click()
   if(key==='d')$('showDepth').click()
   if(key==='v')$('showShade').click()
 }
 if('12345'.includes(key))view([0,1,4,2,3][+key-1]);if(key=='g')gust();if(key=='i')interact()
}
const paper=$('draft')
let draw,diagram=0,latest=0
// Carry the shot into the normal 3D tools without going through a
// preset lens or resetting the guide rods to their resting positions.
function exploreShot(frame,rolling){
 const iris=frame.follow===4
 const breeze=$('breeze').checked
 document.body.classList.remove('clean')
 reset();groom(0);suit(+frame.eva);profileShape(1)
 $('breeze').checked=breeze
 if(!touch.enabled)interact()
 clip(iris?0:frame.mode,frame.walk)
 view(frame.follow,true)
 if(iris){
   studyRest(true)
   irisClose=true
   $('zoomIris').setAttribute('aria-pressed',true)
 }
 s.time=idleTime=frame.time;s.clock=frame.clock
 s.presence=frame.presence??null
 if(frame.expression.winkTime!=null)moments.wink(s,frame.expression.winkTime)
 if(frame.breeze)moments.carry(s,frame.breeze)
 // Contact compensates for the head's lean in screen space. Its resolved
 // camera already contains that offset, so don't apply it a second time.
 const {angle,pitch,at,dist}=frame.actual||frame
 dest={angle,pitch,at:[...at],dist,fov:frame.fov,gate:0}
 Object.assign(s,dest)
 s.drawerX=s.drawerY=s.dolly=0;s.directed=s.framed=false
 manual=!(frame.mode===4&&rolling)
 lights(frame.film===1?3:0)
 $('wind').value=frame.wind;physics()
 $('angle').value=Math.round(frame.light*180/pi)
 $('exposure').value=Math.log2(frame.exposure)
 $('lens').value=frame.aperture
 adjust();setLens()
 s.light=frame.light;s.exposure=frame.exposure;s.cool=frame.cool
 playing(rolling&&!iris)
 if(iris&&rolling)lightSweep(true)
 draw.takeOver()
 s.reseed=false;dirty=true
 scrub();syncProfile();hint()
 $('watch').focus({preventScroll:true})
}
let focusBeforeFilm
const screening=createScreening({
  get:$,icon,toast,explore:exploreShot,render:frame=>draw(frame),aspect:()=>stage.width/stage.height,
  rehearse:frame=>draw.rehearse(frame),
  release(){
    diagram++;dirty=true
    last=performance.now()
    focusBeforeFilm?.focus({preventScroll:true})
  }
})
function startReel(params,fromStart=false){
 if(!draw||failed||saving||points.size||screening.active)return
 panel()
 focusBeforeFilm=document.activeElement
 probe=null;touch.leave();$('cue').hidden=true
 diagram++
 screening.open(params,fromStart)
}
$('watch').onclick=()=>startReel()
$('watchTile').onclick=()=>startReel(null,true)
function guides(enable,links=false){
 s.guides=enable;s.links=enable&&links
 $('links').classList.toggle('on',s.links)
 $('links').setAttribute('aria-pressed',s.links)
 $('links').setAttribute('aria-checked',s.links)
 $('sections').checked=enable&&!links
 $('guides').classList.toggle('on',enable)
 $('guides').setAttribute('aria-pressed',enable)
 paper.hidden=!enable
 if(!enable)paper.width=paper.height=1
 document.body.classList.toggle('guiding',enable)
 diagram++;panel()
 if(enable&&current!==3)aspect(0)
 else if(current===3&&!manual&&s.mode!==4)Object.assign(dest,s.study?plateFrame(innerWidth,innerHeight):standingFrame(s,innerWidth,innerHeight))
 dirty=true
}
$('guides').onclick=()=>guides(!s.guides)
$('plate').onclick=()=>platePose()
$('collarStudy').onclick=()=>detailPose('collar')
$('thighStudy').onclick=()=>detailPose('thigh')
all('[data-detail]').forEach(el=>el.onclick=()=>detailPose(el.dataset.detail))
all('[data-joint]').forEach(el=>el.onclick=()=>inspectJoint(el.dataset.joint))
$('links').onclick=()=>guides(!s.links,true)
$('sections').onchange=()=>guides($('sections').checked)
function updateScene(){
 // On a phone a lateral lean can move a cheek under the tool strip.
 // Frame from the posed head. Manual cameras, crops and study views
 // must retain their exact perspective and point under the pointer.
 const portrait=!manual&&!spin&&(s.follow===0||s.follow===1)&&s.mode!==4
 s.trackFace=portrait&&s.follow===1&&!!reactionLens[s.mode]
 s.frameHead=portrait?limit((1.18-innerWidth/innerHeight)*1.55,0,1):0
 if(play&&s.mode===0){
   const was=inSequence()
   advanceIdle(s,(s.dt||0)*speed,idleTime,$('respond').checked,returned)
   if(was!==inSequence())scrub()
   returned=false
 }
 if(play&&!document.hidden){
   const free=!noMotion.matches&&!points.size&&!s.crop&&!touch.hold&&!drawer&&!spin&&
       typeof s.follow==='number'&&s.follow<4&&s.dist>=35&&!s.material
   const gust=moments.step(s,s.dt||0,speed,free,$('respond').checked,$('breeze').checked)
   if(gust&&$('respond').checked)noticeHair(s,'gust',-gust,speed)
 }else s.air=0
 strideView.paint()
 const revision=diagram
 draw(s)?.then(frame=>{
   if(revision!==diagram||latest>=frame.id||saving||frame.eva!==s.eva)return
   latest=frame.id
   if(paper.width!==stage.width)paper.width=stage.width
   if(paper.height!==stage.height)paper.height=stage.height
   drawGuides(paper.getContext('2d'),frame,innerWidth,innerHeight)
 })
}
function size(){
 diagram++
 let dpr=Math.min(Math.max(1.5,devicePixelRatio),2,Math.sqrt(5800000/(innerWidth*innerHeight)))
 stage.width=Math.round(innerWidth*dpr);stage.height=Math.round(innerHeight*dpr);dirty=true
 if(s.guides){paper.width=stage.width;paper.height=stage.height}
}
onresize=()=>{
 measureDrawer()
 if(!saving)size()
 if(screening.active)screening.invalidate()
 if(manual)return
 if(s.follow==='pair'){Object.assign(dest,pairFrame());dirty=true;return}
 if(s.follow==='dial'){dest.fov=dialFov();dirty=true;return}
 if(s.follow==='mouth'||s.follow==='joint'){Object.assign(dest,plateFrame(innerWidth,innerHeight));dirty=true;return}
 if(s.follow==='ear'){Object.assign(dest,earFrame());dirty=true;return}
 if(jawCamera!==null){Object.assign(dest,jawFrame(jawCamera));dirty=true;return}
 const {angle,pitch}=dest,rotating=spin,side=current===4&&pupilBearing(dest.angle)>1.065
 const preset=document.querySelector('.on[data-aspect]')?.dataset.aspect
 if(current===4&&!irisClose&&dest.dist<17&&(side||pitch>.553))lidView(side?'side':'above')
 else if(side)eyeProfile(true)
 else view(current,false,true)
 // A resize or fullscreen transition must not silently rotate a study.
 Object.assign(dest,{angle,pitch})
 if(preset!=null)mark('aspect',+preset)
 if(rotating)turn(true)
}
$('save').onclick=async()=>{
 const button=$('save')
 if(!draw||saving||failed)return
 saving=button.disabled=true
 button.setAttribute('aria-busy','true')
 toast('Developing 4K frame…')
 clearTimeout(toastTimer)
 const width=innerWidth,height=innerHeight
 try{
   const ratio=width/height
   const w=Math.round(3840*Math.min(1,ratio)),h=Math.round(3840*Math.min(1,1/ratio))
   stage.width=w;stage.height=h
   // Sample a single instant. Additional exposures change only the
   // camera, so a moving hand or lock of hair cannot smear in the still.
   const sheet=draw({...s,dt:0,print:true,drawerX:0,drawerY:0})
   let output=stage
   if(sheet){
     // Snapshot the swapchain before awaiting the section readback.
     output=document.createElement('canvas')
     output.width=w;output.height=h
     const ctx=output.getContext('2d')
     ctx.drawImage(stage,0,0)
     drawGuides(ctx,await sheet,width,height,true)
   }
   const blob=await new Promise(r=>output.toBlob(r,'image/png'))
   if(!blob)throw Error('Empty frame')
   const a=document.createElement('a')
   a.download='Mira-Vale-'+Date.now()+'.png'
   a.href=URL.createObjectURL(blob)
   a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),12000)
   toast('Saved frame · '+w+' × '+h)
 }catch(e){
   console.warn(e);toast('Frame export unavailable')
 }finally{
   button.removeAttribute('aria-busy')
   saving=button.disabled=false
   size()
 }
}
let last=0,settleAt=0,still=false
function animate(now){
 let dt=limit((now-last)*.001,0,.08);last=now
 if(screening.active)screening.tick(now,dt)
 else if(!saving){
 // Use the latest resolved material sample, including during playback.
 // A stationary pointer must never run the hair brush a second time.
 if(probe&&now>=nextProbe){
   const item=touch.pick(probe.clientX,probe.clientY)
   if(item?.area!=null||$('cue').classList.contains('fit'))cue(item,probe)
   nextProbe=now+90
 }
 const moving=touch.advance(dt,s,play&&!s.neutral&&!s.study)
 if(!$('handTools').hidden)gripDisplay()
 s.dt=dt
 // Give a paused macro the quality of the still camera once settled.
 // Keep gusts, body and hair manipulation live even on a paused clip.
 const optical=current===4&&(s.follow==='pair'||s.dist<15&&dest.dist<15)&&s.wind<=.14&&s.mode!==4
 if(moving||s.reseed||points.size||!(s.crop||optical)||s.guides)dirty=true
 if(keySweep){
   keySweep.time+=dt
   const a=1.39*Math.sin(keySweep.phase+keySweep.time*.664)
   s.light=mix(keySweep.start,a,limit(keySweep.time*2,0,1))
   const deg=Math.round(s.light*180/pi)
   if(+$('angle').value!==deg){
     $('angle').value=deg;updateRange($('angle'));$('degrees').value=deg+'°'
   }
   dirty=true
 }
 if(spin){
   if(current===4&&dest.dist<18){
     swingPhase+=dt*.512
     dest.angle=2*pi*Math.round(dest.angle/(2*pi))+eyeSide*(.565+.878*Math.sin(swingPhase))
   }else dest.angle+=dt*.37
   dirty=true
 }
 if(play){s.clock+=dt*speed;if(s.mode===0)idleTime+=dt*speed;s.time=(s.time+dt*speed)%duration();scrub();dirty=true}
 if(dirty){
   settleAt=now+(s.crop?1420:2320)
   still=false
 }else if(!still&&now>=settleAt){
   still=true
   draw({...s,dt:0,print:true,samples:4})
 }
 if(dirty||!still){
 if(current===4)syncProfile()
 if(!manual&&current===3&&s.mode===4)followTurn()
 let t=1-Math.exp(-dt*(points.size?28:10))
 // Interpolate the visible height, not the two factors of a zoom
   // independently. This avoids a pull-back when switching to macro.
   const imagePlane=mix(s.dist*Math.tan(s.fov*.5),dest.dist*Math.tan(dest.fov*.5),t)
   for(let k of ['angle','pitch','dist','gate'])s[k]=mix(s[k],dest[k],t)
   s.fov=2*Math.atan(imagePlane/s.dist)
 s.at=blend(s.at,dest.at,t)
 s.dolly=mix(s.dolly,+s.directed,t)
 makeRoom(dt)
 updateScene()
 const tucked=!s.crop&&(s.tucked??(s.inPlace>.5))
 if($('tucked').checked!==tucked)$('tucked').checked=tucked
 dirty=['angle','pitch','dist','fov','gate'].some(k=>Math.abs(s[k]-dest[k])>.0001)||s.at.some((v,i)=>Math.abs(v-dest.at[i])>.0001)
 }
 }
 if(!failed)requestAnimationFrame(animate)
}
async function start(){
 $('ui').inert=true
 const query=new URLSearchParams(location.search)
 clearFace();physics();size();view(query.has('view')&&query.get('view')!=='reel'?3:0,true);mark('clip',0);playing(play);lights(0);suit(0);groom(+query.has('loose'));surface(0);scrub()
 $('breeze').checked=!noMotion.matches&&!query.has('stillair')
 const namedView=query.get('view')
 $('lipTools').hidden=!query.has('compare')&&!['lips','mouth','turn','profile'].includes(namedView)
 profileShape(query.get('shape')==='original'?0:1)
 const preset=['front','three','side','back'].indexOf(namedView)
 if(preset>=0)aspect(preset,true)
 // Direct links use the same take and camera as the motion reel.
 const performances={idle:[0,0],contact:[5,0],hangar:[5,3],lookout:[1,0],
   salute:[2,2],orrery:[3,2],zero:[4,3],tuck:[8,0],cuff:[9,2],check:[9,2]}
 if(Object.hasOwn(performances,namedView)){
   const rolling=play,[take,lens]=performances[namedView]
   clip(take);playing(rolling);view(lens,true)
 }
 if(namedView==='cheek'){
   // Hold the Contact close-up under a reversible side light. Keep
   // the usual face tracking and release it on the first manual orbit.
   clip(5);view(1,true);playing(false)
   s.time=s.clock=6.657;scrub()
   const at=[.83,159.392+shankRise,6.855]
   const dist=Math.max(42.5,31.2*innerHeight/innerWidth)
   Object.assign(dest,{angle:.408,pitch:-.024,at,dist,fov:.403})
   Object.assign(s,dest)
   $('angle').value=query.has('reverse')?57:-45
   $('exposure').value=.07;$('lens').value=.35
   adjust();setLens()
 }
 if(namedView==='reaction'){
   const rolling=play,take=Number(query.get('take'))
   if(reactionLens[take])clip(take)
   playing(rolling);view(1,true)
   $('angle').value=-47;$('exposure').value=-.03;s.cool=.136;adjust();s.autoKey=true
 }
 if(namedView==='face')view(1,true)
 if(namedView==='wink'){
   const rolling=play
   const t=query.has('at')?Number(query.get('at')):NaN
   wink(true,Number.isFinite(t)?limit(t,0,winkDuration):rolling?0:.95)
   playing(rolling)
 }
 if(namedView==='portrait')view(0,true)
 if(namedView==='suit')view(2,true)
 if(namedView==='pair'){
   eyeSide=query.get('eye')==='left'?1:-1
   bothEyes(true)
 }
 if(namedView==='eyelids'){
   eyeSide=query.get('eye')==='left'?1:-1
   studyRest(true)
   cropHair(true)
   lidView(query.get('angle')||'above',true)
   $('angle').value=eyeSide*45;adjust()
 }
 if(namedView==='eyes'||namedView==='iris'||namedView==='cornea'){
   irisClose=namedView!=='eyes'
   eyeSide=new URLSearchParams(location.search).get('eye')==='right'?-1:1
   view(4,true,true)
 }
 if(namedView==='dial')instrumentCamera()
 if(namedView==='fit'){
   view(2,true);cropHair(true)
   s.time=4.08;dest.angle=.882;dest.pitch=.011
   dest.dist=Math.max(119,innerHeight/innerWidth*110)
   dest.at=[0,126.1+shankRise,1.64];s.follow=null;Object.assign(s,dest)
   $('angle').value=6;adjust();scrub()
 }
 if(namedView==='boots')studyBoots()
 if(namedView==='walk'||namedView==='runway'){
   const rolling=play
   clip(6,query.get('stride'),query.has('source')&&query.get('source')!=='0');playing(rolling);view(3,true)
   s.time=.261;dest.angle=.839
   if(/^[0-3]$/.test(query.get('lane'))){
     const camera=strideLens(+query.get('lane'),query.has('eva'))
     closePlate=camera
     const {angle,pitch,light}=camera
     Object.assign(dest,plateFrame(innerWidth,innerHeight),{angle,pitch})
     $('angle').value=light;$('exposure').value=.02;adjust()
     s.follow=null;s.autoKey=true
     mark('aspect',-1)
   }
   Object.assign(s,dest);scrub()
 }
 if(namedView==='flex'){
   clip(4);playing(false);steady(true)
   s.time=3.42;view(3,true);scrub()
   $('angle').value=42;adjust()
 }
 if(namedView==='hair'){
   const rolling=play
   clip(1);playing(rolling);view(0,true)
   s.time=1.647;dest.angle=Math.PI+.207;dest.pitch=.056
   dest.dist=Math.max(182,innerHeight/innerWidth*82)
   dest.at=[0,139.7+shankRise,-1.22];s.follow=null;Object.assign(s,dest)
   $('angle').value=149;$('exposure').value=.12;adjust();scrub()
 }
 if(namedView==='smile'||namedView==='jaw')expressionStudy(namedView,true,new URLSearchParams(location.search).get('angle'))
 if(namedView==='ear'){
   playing(false);view(1,true)
   s.time=4.084;dest.angle=-1.337;dest.pitch=.039
   dest.dist=Math.max(36,innerHeight/innerWidth*28)
   dest.at=[-5.973,159.+shankRise,.584];s.follow=null;Object.assign(s,dest);scrub()
 }
 if(namedView==='temple'||namedView==='ear'&&new URLSearchParams(location.search).has('detail'))earStudy(new URLSearchParams(location.search).get('side')==='left'?1:-1,true)
 if(namedView==='neck'){
   clip(1);playing(false);view(0,true)
   s.time=1.3;dest.angle=-.30;dest.dist=Math.max(87,innerHeight/innerWidth*46)
   dest.at=[2.1,154.11+shankRise,1.64];s.follow=null;Object.assign(s,dest);scrub()
 }

 if(Object.hasOwn(closePlates,namedView))detailPose(namedView,true)
 if(Object.hasOwn(jointViews,namedView)){
   const back=namedView==='hand'&&query.get('angle')==='back'
   // Preserve the original closed palm for existing grip study links.
   const pinch=query.has('pinch')
   const curl=query.has('curl')?limit(+query.get('curl')||0,-.21,.94):back&&!pinch?relaxedHand:.94
   // The rig names arms from the front camera. URLs use Mira's own left and right.
   const digit=fingerNames.findIndex(n=>n.split(' ')[0]===query.get('digit'))
   const focus=query.has('macro')?(pinch?{index:5,x:20.24,y:65.21,z:5.98}:tips[digit]||tips[0]):null
   inspectJoint(namedView,query.get('side')==='right'?'L':'R',curl,back,pinch,focus,[],digit)
 }
 if(namedView==='study'){
   const stop=['front','three','side','back'].indexOf(query.get('angle'))
   platePose(stop<0?2:stop,true)
 }
 // Hand off the turntable bearing, including the return through -180°.
 if(['study','scale','headshot'].includes(namedView)&&query.has('yaw')&&Number.isFinite(+query.get('yaw'))){
   const deg=limit(+query.get('yaw'),-360,360)
   s.angle=dest.angle=deg*pi/180
   const offset=namedView==='scale'?40.74:45
   $('angle').value=(Math.round(deg-offset)+540)%360-180
   adjust();s.autoKey=true;mark('aspect',-1)
 }
 if(query.has('joints'))guides(true,true)
 else if(namedView==='guides'||query.has('guides'))guides(true)
 if(namedView==='guides'){studyRest(true);cropHair(true);aspect(0,true)}
 else if(s.guides)Object.assign(s,dest)
 if(query.has('dawn')||query.has('night'))lights(3)
 if(!$('lipTools').hidden&&current!==4){
   if(query.has('trace'))traceLips(true)
   if(query.has('sweep'))lightSweep(true)
 }
 if(current===4){
   if(namedView==='cornea'||namedView!=='eyelids'&&query.get('angle')==='side')eyeProfile(true,true)
   if(namedView!=='eyelids'&&query.get('angle')==='above')lidView('above',true)
   if(query.has('sweep'))lightSweep(true)
   lidStop(Number(query.get('lid'))||0)
   irisMode(query.has('shadows')?3:query.has('relief')?2:query.has('clear')?1:0)
   const mm=query.get('pupil')
   if(mm&&Number.isFinite(+mm)){$('diameter').value=mm;setPupil(false)}
 }
 if(query.has('clean')&&namedView!=='reel')hide()
 if(namedView!=='reel'&&query.has('at')&&Number.isFinite(+query.get('at'))){
   playing(false);s.time=s.clock=limit(+query.get('at'),0,duration());scrub()
 }
 if(query.has('panel')){
   const section=query.get('panel')
   if(['detail','material','body'].includes(section)){inspectPage(section);panel('surface')}
   if(['expression','lights','interact','reel'].includes(section))panel(section)
 }
 if(namedView!=='reel'&&s.mode===0&&query.has('at'))idleTime=s.time
 if(query.has('live')&&s.mode===0&&Number.isFinite(+query.get('live'))){
   playing(false)
   idleTime=s.clock=limit(+query.get('live'),0,86400)
   s.time=idleTime%duration()
   advanceIdle(s,0,idleTime)
   scrub()
 }
 if(query.has('rest'))studyRest(true)
 if(query.has('pose'))mouthPose(query.get('pose'))
 else if(namedView==='enamel')mouthPose('grin')
 if(query.has('crop'))cropHair(true,false)
 if(query.has('tuck'))ear(true)
 if(query.has('eva'))suit(1)
 if(query.get('surface')==='clay')surface(1)
 if(query.get('surface')==='normals')surface(2)
 if(query.get('surface')==='strain')surface(3)
 if(query.get('surface')==='silhouette')surface(4)
 draw=await init(stage,label=>{if(!failed)$('phase').textContent=label},query.get('detail')==='ultra')
 if(failed)return
 // Reveal the first completed frame with the chosen camera in place.
 let ready
 if(play&&s.mode===0){advanceIdle(s,0,idleTime,$('respond').checked);scrub()}
 if(namedView==='reel'){
   startReel(query)
   await screening.prepare()
   screening.tick(performance.now(),0,p=>{ready=p})
 }else{
   s.measure=p=>{ready=p}
   s.startAdapted=true
   makeRoom(0)
   updateScene()
   delete s.startAdapted
   delete s.measure
 }
 await ready
 if(failed)return
 $('ui').inert=screening.active
 $('loading').hidden=true
 last=performance.now()
 requestAnimationFrame(animate)
}
start().catch(window.problem)
