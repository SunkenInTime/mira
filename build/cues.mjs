// Run with node build/cues.mjs. Uses the same rig and event clock as the live cut.
import assert from 'node:assert/strict'
import {createMoments,driftFrame,crosswind} from '../cut/cues.js'
import {rig,winkDuration} from '../cut/motion.js'
import {advanceIdle} from '../cut/presence.js'
const scene=()=>({mode:0,angle:0,pitch:0,dist:106,at:[0,153,0],wind:.13,
  expression:{},presence:{weight:1},follow:0})
const near=(x,y,eps=1e-6)=>assert.ok(Math.abs(x-y)<eps,`${x} to ${y}`)
const track=(s,t,gesture={})=>rig(t%8,0,null,gesture,s.eva,s.presence)
for(let i=0;i<=200;++i){
  const w=crosswind(i/200)
  assert.ok(w>=0&&w<=1)
}
near(crosswind(0),0);near(crosswind(1),0)
for(const rate of [.25,.5,1,1.5]){
  let seed=128
  const moments=createMoments(()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const s=scene(),dt=1/60
  moments.reset(s)
  const gusts=[],brush=[],wink=[]
  for(let i=0;i<60*360;i++){
    if(moments.step(s,dt,rate,true,true,true))gusts.push(i/60)
    const e=s.expression
    const count=+(e.brushTime!=null) + +(e.winkTime!=null) + +(s.air!==0)
    assert.ok(count<2)
    if(e.brushTime===0)brush.push(i/60)
    if(e.winkTime===0)wink.push(i/60)
  }
  assert.ok(gusts[0]>=4&&gusts[0]<8)
  assert.ok(brush.length>=3&&wink.length>=3&&gusts.length>=7)
  for(const times of [gusts,brush,wink]){
    const intervals=times.slice(1).map((t,i)=>t-times[i])
    assert.ok(Math.max(...intervals)-Math.min(...intervals)>1)
  }
  console.log(rate+'x  first breeze / wink / tuck',...[gusts,wink,brush].map(a=>a[0].toFixed(2)))
  moments.reset(s)
  for(let i=0;i<60*90;i++){
    moments.step(s,dt,rate,false,true,true)
    assert.equal(s.air,0);assert.deepEqual(s.expression,{})
  }
  const test=(setup,react,weather)=>{
    const s=Object.assign(scene(),setup)
    moments.reset(s)
    for(let i=0;i<60*90;i++){
      moments.step(s,dt,rate,true,react,weather)
      assert.deepEqual(s.expression,{})
      if(s.mode===4||!weather||s.crop||s.study||s.guides||s.neutral)assert.equal(s.air,0)
    }
  }
  for(const o of [{mode:4},{mode:6},{study:true},{guides:true},{neutral:true},{material:1}])test(o,true,true)
  test({},false,false)
  moments.wink(s)
  moments.step(s,1/60,rate,true,false,false)
  assert.ok(s.expression.winkTime>0)
  moments.wink(s,1.05)
  near(s.expression.winkTime,1.05)
  moments.step(s,1/60,rate,true,false,false)
  near(s.expression.winkTime,1.05+rate/60)
  moments.reset(s)
  assert.deepEqual(s.expression,{})
}
for(const eva of [false,true]){
  for(const width of [390,820,1920]){
    for(const clean of [false,true]){
      const frame=t=>driftFrame(t,eva,width/935,935,clean)
      const a=frame(0),b=frame(8)
      for(const k of ['angle','pitch','dist']){
        near(a[k],b[k]);near(frame(.001)[k]-a[k],b[k]-frame(7.999)[k],.001)
      }
      near(a.at[1],b.at[1])
    }
  }
  for(const [event,length] of [['winkTime',winkDuration],['brushTime',8]]){
    const s=scene()
    s.eva=eva;s.presence=null
    for(let j=0;j<=length*30;j++){
      const u=j/30,t=37.05+u
      advanceIdle(s,j?1/30:0,t)
      const a=track(s,t),b=track(s,t,{[event]:u})
      assert.ok([...b.bones,...b.pose,...b.lidRest].every(Number.isFinite))
      for(const id of [61,62]){
        for(let i=16*id;i<16*(id+1);i++)near(a.bones[i],b.bones[i],1e-4)
      }
      if(event==='winkTime'&&u===1){
        assert.ok(Math.abs(b.wink)>.995)
        assert.ok(b.pose[0]<.11)
      }
    }
  }
}
// The idle track continues underneath. At the end of the gesture the
// face and neck must land on that track, including a look to either side.
for(const clock of [0,1.6,4.97,12.3,17.2,23.8,37.5,39.81]){
 for(const side of [-1,1]){
   const s=scene()
   s.presence=null
   advanceIdle(s,0,clock)
   const normal=track(s,clock)
   const performance=t=>track(s,clock,{winkTime:t,winkSide:side})
   const peak=performance(1.63)
   const end=performance(2.79)
   assert(peak.pose[3]>.68 && end.pose[3]>.42)
   assert(end.features[0]<peak.features[0]-.06)
   assert.equal(end.wink,0*side)
   for(const delta of [0,.001]){
     const done=performance(winkDuration-delta)
     for(const k of ['bones','features','pose','lidRest']){
       done[k].forEach((v,i)=>near(v,normal[k][i],1e-5))
     }
   }
 }
}
console.log('Moment spacing, manual overrides, wink recovery, drift loop and planted heels pass for Pilot and EVA.')
