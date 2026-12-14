// Exercise the shipped gesture curves on the actual rig. No ONNX runtime
// or reference footage is required. Run with node build/gestures.mjs.
import assert from 'node:assert/strict'
import {rig,minus,plus,scale,cross,dot,massCloud,shankRise,idleSpan} from '../cut/motion.js'
import {gestureAt} from '../cut/gestures.js'
import {gestureTracks} from '../cut/gesture-tracks.js'

const {hypot,max,abs,acos,PI}=Math
const hz=60
const names=['Idle','Lookout','Salute','Orrery','Zero G','Contact','Runway','Study','Hair tuck','Cuff check']
const length=v=>hypot(...v)
const gap=(a,b)=>length(minus(a,b))
const marker=(b,k,[x,y,z])=>[0,1,2].map(i=>b[k*16+i]*x+b[k*16+4+i]*y+b[k*16+8+i]*z+b[k*16+12+i])
const angle=(a,b,k)=>{
 let trace=0
 for(let i=k*16;i<k*16+12;i++)trace+=a[i]*b[i]
 return acos(max(-1,Math.min(1,(trace-1)/2)))*180/PI
}
const maxError=(a,b,i=0,end=a.length)=>{
 let value=0
 for(;i<end;i++)value=max(value,abs(a[i]-b[i]))
 return value
}

function fingerAudit(eva){
 // Start a fine adjustment while the hand is already closing. Merely
 // enabling the individual controls must never move a resting thumb.
 const pose=(side,values)=>{
   const value={['armX'+side]:side==='R'?27:-27,['armY'+side]:side==='R'?28:29,['armZ'+side]:24}
   for(const key of Object.keys(values))value[key+side]=values[key]
   return rig(1.59,0,{value},{},eva)
 }
 for(const side of ['L','R']){
   const b=side==='R'?25:3,sign=side==='R'?1:-1
   const tips=(state,i)=>marker(state.bones,b+(i===4?16:5+i*3),
     i===4?[20.45*sign,71,7.95]:[21*sign,[65.28,64.87,65.89,68.09][i],5.6-i*2.1])
   for(let i=0;i<=46;i++){
     const curl=-.21+i*.025
     const a=pose(side,{curl}),c=pose(side,{curl,middleCurl:.00002})
     for(let j=0;j<5;j++)assert(gap(tips(a,j),tips(c,j))<.001,'Discontinuous start of individual curl')
   }
   const base=pose(side,{curl:0}),small=pose(side,{ringCurl:.106}),large=pose(side,{ringCurl:.94})
   const change=(after,i)=>gap(tips(base,i),tips(after,i))
   assert(change(small,2)>.03&&change(small,1)<.00001,'Keep small adjustments local')
   assert(change(large,2)>change(large,3)&&change(large,1)>change(large,0),'Move the neighbours of a closing ring finger')
   const pressure=curl=>pose(side,{curl,pinch:1}).padContacts[side==='R'?15:7]
   assert(pressure(.8)===0&&pressure(.91)>0&&pressure(.91)<pressure(.94),'Squeeze only at the end of a pinch')
 }
}

function flightAudit(eva){
 // Independently check the full world transforms, including the viewer's
 // centering and the interpolated rotation between stored samples.
 const cloud=massCloud[+eva],mass=cloud.reduce((m,p)=>m+p[1],0)
 const centre=[0,96+shankRise*.5,0],motion=[]
 let previous,drift=0
 const rate=2*hz
 for(let i=0;i<=8*rate;i++){
   const {bones}=rig(i/rate,4,null,{},eva)
   const now=cloud.map(([k,,x,y,z])=>minus(marker(bones,k,[x,y,z]),centre))
   let c=[0,0,0],L=[0,0,0]
   for(let j=0;j<now.length;j++){
     const weight=cloud[j][1]/mass
     c=plus(c,scale(now[j],weight))
     if(previous)L=plus(L,scale(cross(previous[j],now[j]),weight*rate))
   }
   drift=max(drift,length(c))
   if(previous)motion.push(L)
   previous=now
 }
 const average=scale(motion.reduce(plus),1/motion.length)
 const driftL=max(...motion.map(x=>gap(x,average)))/length(average)
 console.log(eva?'EVA':'Pilot','flight centre error (cm)',drift.toExponential(2),
   'momentum variation',(driftL*100).toFixed(4)+'%')
 assert(drift<.00001&&average[0]>450&&driftL<.004,'Check free-flight centering and run lab9/flight.py')
}

for(const eva of [false,true]){
 const variant=gestureTracks[+eva],suit=eva?'EVA':'Pilot'
 for(const [key,beats] of Object.entries(variant)){
   for(const [start,end,track] of beats){
     for(const row of track)assert(row.length===39&&row.every(Number.isSafeInteger))
     for(const j of [0,1,track.length-2,track.length-1])assert(track[j].every(x=>x===0))
     assert(end>start&&start>=0&&end<=(key==='live'?idleSpan:key==='5'?16:8))
     assert(track.some(row=>row.some(x=>x!==0)),key+' empty transition')
   }
 }
 assert.deepEqual(Object.keys(variant),['0','1','2','3','4','5','8','live'])
 // Neither the SOMA walk nor the cuff's original two inferred reaches
 // should get a second layer. Holds must use the original finger contact.
 for(const [m,a,b] of [[2,1.92,4.23],[3,1.95,6.15],[4,1.52,8],[8,2.14,3.27],[6,0,8],[9,0,8]]){
   for(let i=0;i<=32;i++){
     const t=a+(b-a)*i/32
     assert(!gestureAt(m,t,eva),names[m]+' altered contact')
     const sample=blocking=>rig(t,m,null,{blocking},eva).bones
     assert.deepEqual(sample(false),sample(true))
   }
 }
 // At slow as well as normal playback the entrance and exit of each
 // gesture should be invisible. Compare the actual hand and arm links to
 // their rest lengths, and catch a wrist snap even on a single frame.
 for(const key of Object.keys(variant)){
   const live=key==='live',mode=live?0:+key
   const duration=live?idleSpan:mode===5?16:8
   const label=suit+' '+(live?'Live idle':names[mode])
   const sample=t=>rig(live?t%8:t,mode,null,{},eva,live?{clock:t}:undefined).bones
   const first=sample(0)
   const lastVelocity=[]
   let previous=first,speed=0,separation=0,boot=0,head=0,tip=0,release=0
   for(let i=1;i<=duration*hz;i++){
     const b=sample(i/hz)
     for(const side of [-1,1]){
       const j=side===1?25:3
       const elbow=[side*18.16,110.93,.66],wrist=[side*23,86.42,2.6],palm=[side*23,81,2.6]
       separation=max(separation,gap(marker(b,j,elbow),marker(b,j+1,elbow)),
         gap(marker(b,j+1,wrist),marker(b,j+2,palm)))
       speed=max(speed,angle(b,previous,j+2)*hz)
       if(mode===8&&i/hz>2.5&&i/hz<4.35){
         // A wrist position can be continuous and still jump in speed
         // as the elbow reaches maximum flexion on the way off the ear.
         const v=scale(minus(marker(b,j+2,palm),marker(previous,j+2,palm)),hz/100)
         if(lastVelocity[j])release=max(release,gap(v,lastVelocity[j])*hz)
         lastVelocity[j]=v
       }
       tip=max(tip,gap(marker(b,j+2,[23*side,69,3]),marker(previous,j+2,[23*side,69,3]))*hz/100)
     }
     if(mode!==4)boot=max(boot,maxError(b,first,16*61,16*63))
     head=max(head,angle(b,previous,2)*hz)
     previous=b
   }
   const endError=live?0:maxError(first,previous,0,16*55)
   console.log(label,'deg/s hand',speed.toFixed(1),'head',head.toFixed(1),
     'tip m/s',tip.toFixed(2),'separation',separation.toExponential(1),
     'boot',boot.toExponential(1),'loop',endError.toExponential(1))
   assert(boot<1e-5&&separation<1e-5&&endError<1e-5,label+' contact or loop error')
   const passive=live||mode===0||mode===1||mode===5
   assert(speed<(passive?45:300)&&head<190&&tip<2.7,label+' check moving joints')
   assert(release<3.8,label+' stiff release')
 }
 fingerAudit(eva)
 flightAudit(eva)
}
