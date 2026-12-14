// node build/stride.mjs
// Inspect the live rig at playback speed. build/verify.mjs --cut separately
// measures each contact on the finished mesh, including tread travel.
import assert from 'node:assert/strict'
import {rig,shankRise,bootContact,gaitCadence,minus,dot,unit} from '../cut/motion.js'
import {somaTakes,somaFrame,somaSkeleton} from '../cut/soma.js'

if(process.argv.includes('--sole-grid')){
  // The offline pose fit needs the same ankle offset the runtime will use.
  // Sample the built-in lasts before the renderer loads the final tread.
  const data=new Float64Array(2*1281*51*2)
  let i=0
  for(const eva of [false,true])for(let p=-320;p<=960;p++)for(let j=0;j<=50;j++){
    const [y,z]=bootContact(eva,p/1000,j/50)
    data[i++]=y
    data[i++]=z
  }
  process.stdout.write(Buffer.from(data.buffer))
}else{
  for(const eva of [false,true]){
  checkWalk(eva,'refined')
  checkWalk(eva,'runway')
    checkSoma(eva)
  }
}

function point(b,id,x,y,z){
  const k=16*id
  return [0,1,2].map(i=>b[k+i]*x+b[k+4+i]*y+b[k+8+i]*z+b[k+12+i])
}

function track(time,eva,j,touch,walk){
  const {bones:b,sole,gaitSupport,gaitSpeed}=rig(time,6,touch,{},eva,null,walk)
  const s=2*j-1,a=3+22*j
  const hip=point(b,0,s*8,95.26,-1.1)
  const knee=point(b,50+j,s*9.71,52.77,.6)
  const ankle=point(b,52+j,s*12.5,11-shankRise,0)
  const shoulder=point(b,a,s*13.72,138.87,-.4)
  const elbow=point(b,a,s*18.16,110.93,.66)
  const wrist=point(b,a+1,s*23,86.42,2.6)
  const same=(p,q,rest=0)=>{
    const distance=Math.hypot(...minus(p,q))
    assert(Math.abs(distance-rest)<1e-6,`Changed joint spacing at ${time} s, side ${j}`)
  }
  same(hip,point(b,50+j,s*8,95.26,-1.1))
  same(knee,point(b,52+j,s*9.71,52.77,.6))
  same(ankle,point(b,61+j,s*12.5,11-shankRise,0))
  same(elbow,point(b,a+1,s*18.16,110.93,.66))
  same(wrist,point(b,a+2,s*23,81,2.6))
  same(hip,knee,Math.hypot(1.71,42.49,1.7))
  same(knee,ankle,Math.hypot(2.79,41.77+shankRise,.6))
  same(shoulder,elbow,Math.hypot(4.44,27.94,1.06))
  same(elbow,wrist,Math.hypot(4.84,24.51,1.94))
  if(walk==='soma'){
    // The source skeleton has different proportions. Its rotations and
    // the residual hip motion must survive the transfer to Mira's links.
    const f=somaFrame(time,eva),arm=j?11:17,leg=j?22:26
    const axis=(q,p0,p1)=>{
      const [x,y,z,w]=unit(f.orientations[q])
      const ray=[1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y)]
      same(unit(minus(p1,p0)),ray.map(v=>s*v))
    }
    axis(arm,shoulder,elbow)
    axis(arm+1,elbow,wrist)
    axis(leg,hip,knee)
    axis(leg+1,knee,ankle)
    same(shoulder,point(b,48+j,s*13.72,138.87,-.4))
    const root=point(b,0,0,95.26,-1.1)
    same([root[0],root[2]+1.1],[100*f.positions[0][0],100*(f.positions[0][2]-f.travel)])
    assert.equal(gaitSpeed,somaTakes[+eva].gaitSpeed)
    assert.equal(sole[j],0)
  }
  const bend=Math.acos(Math.min(1,dot(unit(minus(knee,hip)),unit(minus(ankle,knee)))))
  return {hip,knee,ankle,wrist,elbow,bend:bend*180/Math.PI,flex:sole[j],support:gaitSupport}
}

function checkWalk(eva,walk){
  const pose=(time,side,touch)=>track(time,eva,side,touch,walk)
  // Six pairs of steps must still line up with the sound track. Both
  // connections to the next cycle should be continuous in velocity.
  assert.equal(8*gaitCadence,6)
  const fps=60
  for(let j=0;j<2;j++){
    let min=Infinity,max=0,swing=0,flex=0,hit=0
    const peaks={knee:0,ankle:0,wrist:0}
    const path=Array.from({length:8*fps},(_,i)=>pose(i/fps,j))
    for(let i=0;i<path.length;i++){
      const p=path[i],q=path[(i+1)%path.length]
      const prev=path.at(i-1)
      for(const key of Object.keys(peaks)){
        const dv=minus(minus(q[key],p[key]),minus(p[key],prev[key]))
        peaks[key]=Math.max(peaks[key],Math.hypot(...dv)*fps*fps/100)
      }
      const phase=(i*gaitCadence/fps+(1-j)*.5)%1
      min=Math.min(min,p.bend)
      max=Math.max(max,p.bend)
      swing=Math.max(swing,Math.abs(q.bend-p.bend))
      if(phase===0){
        // At heel strike, the arm on that side trails the hip.
        assert(p.wrist[2]<p.hip[2]&&p.ankle[2]>p.hip[2])
        hit++
      }
      if(phase<=p.support)flex=Math.max(flex,p.flex)
      if(i%10===0){
        const side=j?'R':'L'
        pose(i/fps,j,{value:{['armY'+side]:23,['legZ'+side]:14}})
      }
    }
    assert.equal(hit,6)
    assert(flex>0,'No forefoot flexion under load')
    assert(min>0&&max<90,'Knee locked or folded back')
    assert(swing<7,'Abrupt knee change over one frame')
    // Catch the short reversals near toe-off and arm swing that are
    // easy to miss when only comparing poses at the two heel strikes.
    assert(peaks.knee<20&&peaks.ankle<20&&peaks.wrist<7,'Abrupt change in velocity')
    const dt=.0001
    const toeOff=(path[0].support+(1-j)*.5)/gaitCadence
    for(const t of [0,1/(2*gaitCadence),toeOff]){
      const left=pose(t===0?8-dt:t-dt,j)
      const mid=pose(t,j),right=pose(t+dt,j)
      const preroll=t===0&&pose(-dt,j)
      for(const key of ['hip','knee','ankle','elbow','wrist']){
        if(preroll)assert(Math.hypot(...minus(preroll[key],left[key]))<1e-7)
        const dv=minus(minus(right[key],mid[key]),minus(mid[key],left[key]))
        assert(Math.hypot(...dv)/dt<1,`Velocity discontinuity on ${key} at ${t}`)
      }
    }
    console.log(walk,eva?'EVA':'Pilot','side',j,'knee range',min.toFixed(1),'to',max.toFixed(1),
      'degrees, peak change',swing.toFixed(2),'degrees per frame, loaded sole flex',
      (flex*180/Math.PI).toFixed(1),'degrees, peak accelerations (m/s²)',
      Object.entries(peaks).map(([key,p])=>key+' '+p.toFixed(2)).join(', '))
  }
}

function checkSoma(eva){
  const {frames,fps,name,heelFrames,loopStart,loopFrames,gaitSpeed}=somaTakes[+eva]
  const {decodedFrames,boundaryFrames,names,parents}=somaSkeleton
  assert.equal(frames.length,decodedFrames-2*boundaryFrames)
  assert.equal(names.length,30)
  assert.equal(parents.length,names.length)
  assert.equal(frames[0].boundary,'context')
  assert.equal(frames.at(-1).boundary,'target')
  assert.equal(loopFrames*gaitCadence,fps)
  assert.equal(loopStart,heelFrames[0])
  for(const f of frames){
    assert.equal(f.positions.length,names.length)
    assert.equal(f.orientations.length,names.length)
    assert.equal(f.contacts.length,4)
    assert(f.positions.flat().every(Number.isFinite))
    assert(f.orientations.every(q=>Math.abs(Math.hypot(...q)-1)<1e-6))
  }
  for(let n=-loopFrames;n<6*loopFrames;n++){
    const t=n/fps
    const index=loopStart+(n+loopFrames)%loopFrames
    assert.equal(somaFrame(t,eva),frames[index])
    const next=frames[index+1],half=somaFrame(t+.5/fps,eva)
    for(let j=0;j<names.length;j++){
      // Include the last half-frame, which approaches the predicted
      // target without ever blending it with the context.
      const expected=frames[index].positions[j].map((x,k)=>(x+next.positions[j][k])*.5)
      assert(Math.hypot(...minus(half.positions[j],expected))<1e-8)
    }
  }
  for(let i=0;i<2*loopFrames;i++)for(let j=0;j<2;j++)track(i/(2*fps),eva,j,null,'soma')
  console.log(name,frames.length,'SOMA samples at',fps,'Hz. Raw heel frames',heelFrames.join(', '),
    'and belt speed',gaitSpeed.toFixed(2),'cm/s. Link lengths and directions preserved.')
}
