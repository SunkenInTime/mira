// node build/expression.mjs
// Sample the actual rig and the viewer's eye target. Check continuity
// independently of the portrait review, including the short film Idle.
import assert from 'node:assert/strict'
import {rig,idleSpan,minus,dot} from '../cut/motion.js'
import {advanceIdle,aimIdle,noticeHair} from '../cut/presence.js'

const lens=()=>({mode:0,follow:0,at:[0,154,0],angle:0,pitch:0,dist:95})
function live(p,eva=false,touch,expression){
 const r=rig(p.clock%8,0,touch,expression,eva,p)
 aimIdle(p,r.attention,r.bones,r.pose)
 return r
}
function face({pose,features,brow,lidRest}){
 const [blink,x,y,smile]=pose,[jaw,cheek,furrow,asym]=features,[upper,lower]=lidRest
 return {blink,x,y,smile,jaw,cheek,furrow,asym,brow,upper,lower}
}
function near(a,b,context){
 assert(Math.abs(a-b)<1e-7,context+' changed from '+a+' to '+b)
}

// The fastest moves are eyelid closure and the saccade in Contact.
// Catch one-frame jumps in the slower channels separately at 60 Hz.
const step={blink:.45,x:6,y:4,smile:.04,jaw:.05,cheek:.065,furrow:.065,asym:.09,brow:.11,upper:.015,lower:.015}
let samples=0
for(const eva of [false,true]){
 for(const mode of [0,1,2,3,4,5,6,7,8,9,'live']){
   const seconds=mode==='live'?idleSpan:mode===5?16:8
   const camera=lens()
   let first,previous
   for(let i=0;i<=seconds*60;i++){
     const t=i/60
     if(mode==='live')advanceIdle(camera,i?1/60:0,t)
     const r=mode==='live'?live(camera.presence,eva):rig(t,mode,null,{},eva)
     const f=face(r)
     const context=(eva?'EVA ':'Pilot ')+mode+' at '+t
     assert(Math.abs(f.x)<=17&&f.y>=-10&&f.y<=13,context)
     assert(f.jaw>=0&&f.jaw<=1&&f.smile>=-.75&&f.smile<=1,context)
     assert(f.upper>=0&&f.lower>=0&&f.upper+f.lower<.3,context)
     for(const key in step){
       assert(Number.isFinite(f[key]),context+' '+key)
       if(previous)assert(Math.abs(previous[key]-f[key])<step[key],context+' jump in '+key)
     }
     if(mode===5){
       near(f.blink,r.act.blink,context)
       near(f.jaw,Math.max(0,r.act.open),context)
       if(t>=8&&t<=13)for(const key of ['smile','brow','asym','furrow'])near(f[key],r.act[key],context+' '+key)
     }
     first??=f
     previous=f
     samples++
   }
   // Live breathing and weight shift intentionally cross the 40s seam.
   const seam=mode==='live'?face(live({...camera.presence,clock:idleSpan-1e-9},eva)):first
   for(const key in step)near(previous[key],seam[key],mode+' seam '+key)
 }
}

// Each visual axis should intersect the chosen lamp, in both suits.
// Intersect the ray from each eye with a plane through the target, in
// head coordinates. These are the same centres used by the cap shader.
const point=(m,[x,y,z])=>[0,1,2].map(i=>m[i]*x+m[i+4]*y+m[i+8]*z+m[i+12])
const targets=[[1.91,0],[2.47,1],[3.19,1],[3.73,0],[4.76,2],[5.066,2],[5.55,0]]
let rays=0,miss=0
for(const eva of [false,true]){
 for(const orbit of [0,-5.47,-1.7,1.41,3.08,12.16]){
   for(const [t,index] of targets){
     const r=rig(t,3,{value:{orbit}}, {},eva),head=r.bones.slice(32,48)
     const start=(55+index)*16
     const at=point(r.bones.slice(start,start+16),[0,0,[0,3.6,5.21][index]])
     near(r.fixation[0],1,'Orrery focus at '+t)
     for(const side of [-1,1]){
       const d=minus(at,point(head,[3.008*side,161.032,6.321]))
       const [x,y,z]=[0,4,8].map(i=>dot(d,head.slice(i,i+3)))
       const u=(r.pose[1]-side*r.fixation[1])/(36*1.78)
       const v=-(r.pose[2]+1.251)/(36*1.78)
       const error=Math.hypot(u*z-x,v*z-y)
       assert(z>0&&error<(index ? .58*r.k : 2.03*r.k),'missed '+index+' by '+error+' cm at '+t+' orbit '+orbit+' EVA '+eva)
       miss=Math.max(miss,error)
       rays++
     }
   }
 }
}
console.log(rays,'Orrery sight lines reached their targets. Maximum offset',miss.toFixed(3),'cm')

const neutral=face(rig(0,7))
assert.deepEqual(neutral,{blink:0,x:0,y:0,smile:0,jaw:.008,cheek:0,furrow:0,asym:0,brow:0,upper:.109,lower:.048})
const idle=t=>face(live({clock:t}))
near(idle(1.72).smile,.42710198581211245,'Idle greeting')
assert(idle(4.72).furrow>idle(5.57).furrow)
assert(idle(5.57).brow>idle(6.33).brow&&idle(5.57).smile<idle(6.33).smile)
assert.equal(idle(2.791).blink,1)
const duringSmile=face(live({clock:33.43,noticed:.3}))
assert(duringSmile.smile>.18&&duringSmile.cheek>.13,'Smile dropped on return')

// Pausing and orbiting keep the same saved lens. Layering the controls
// must still reach the individual channels without disturbing that lens.
const camera=lens()
advanceIdle(camera,0,6.33)
const base=face(live(camera.presence))
camera.angle=1.2
assert.deepEqual(face(live(camera.presence)),base)
const touch={value:{gazeX:3,gazeY:-1,brow:.13,smile:.05,jaw:.1},blink:[1,0]}
const edit=face(live(camera.presence,false,touch,{brow:.07,smile:.03,jaw:.05,frown:.2,squint:.1}))
for(const [key,value] of Object.entries({x:3,y:-1,brow:.2,smile:.08,jaw:.15,furrow:.2,cheek:.1,blink:0}))
 near(edit[key]-base[key],value,'manual '+key)
assert.deepEqual(touch.blink,[1,0])

// A long orbit earns a single response from the direction of return.
// Moving across the lens again must not switch the leading eyebrow.
for(const side of [-1,1]){
 const s=lens()
 advanceIdle(s,0,12)
 s.angle=side*1.1
 advanceIdle(s,.1,13.1)
 s.angle=side*.12
 advanceIdle(s,.1,13.67)
 const p=s.presence
 assert.equal(p.recognized,13.67)
 s.angle=-side*.7
 advanceIdle(s,.1,13.96)
 const greeting=face(live(p))
 assert(greeting.asym*side>0)
 advanceIdle(s,.1,14.89)
 assert(greeting.brow>face(live(p)).brow+.14)
}
// Hair reaches the brow faster than the long ends lift. Pause and
// double-tap must not advance or restart the gesture.
for(const side of [-1,1]){
 const s=lens()
 advanceIdle(s,0,11.833)
 noticeHair(s,'gust',side)
 const p=s.presence
 advanceIdle(s,.079,11.912)
 advanceIdle(s,.072,11.984)
 const wince=face(live(p))
 near(wince.blink,.732,'Gust')
 // Lid motion leads. The brow peaks about 125 ms later.
 const peak=face(live({...p,clock:p.clock+.126,hairCue:{...p.hairCue,age:.277}}))
 assert(peak.asym*side>.105&&peak.asym*side>wince.asym*side&&peak.blink<wince.blink)
 noticeHair(s,'gust',-side)
 advanceIdle(s,0,11.984)
 assert.deepEqual(face(live(p)),wince)
 s.dt=.016
 for(let i=1;i<108;i++)advanceIdle(s,.008,11.984+.008*i)
 assert(!p.hairCue)
 const quiet=face(live(p))
 noticeHair(s,'tuck')
 for(let i=1;i<=44;i++)advanceIdle(s,.008,12.84+.008*i)
 assert(face(live(p)).smile>quiet.smile+.07)
 advanceIdle(s,.016,11.984)
 assert(!p.hairCue)
 for(const key of ['neutral','crop','study','guides']){
   s[key]=true;noticeHair(s,'gust',side)
   assert(!p.hairCue);s[key]=false
 }
}
// A gust just before the natural blink should still give one closing.
const catchWind=lens()
advanceIdle(catchWind,0,2.39)
noticeHair(catchWind,'gust')
advanceIdle(catchWind,.151,2.541)
assert.equal(face(live(catchWind.presence)).blink,0)
advanceIdle(catchWind,.25,2.791)
assert.equal(face(live(catchWind.presence)).blink,1)
console.log(samples,'face samples across both suits, loop seams, manual controls, gusts, tucks and return looks passed')
