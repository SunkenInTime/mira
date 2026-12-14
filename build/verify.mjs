// Use node build/verify.mjs for the editable viewer. No browser dependencies.
import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
const base=new URL(process.argv.includes('--cut')?'../cut/':'../public/',import.meta.url)
const read=file=>fs.readFileSync(new URL(file,base),'utf8')
const {rig,fitFootwear,garmentResponse,idleSpan,gaitCadence=.75,shankRise=0}=await import(new URL('motion.js',base))
const {createHair,GUIDES,NODES,FIBRES,SAMPLES}=await import(new URL('hair.js',base))
if(process.argv.includes('--cut')){
  const {stageSources}=await import(new URL('gpu.js',base))
  // The hair, face readback and sleeve tools also append WGSL passes.
  // A declaration it needs can appear *after* the entry point.
  const snippet=[
    '/* nested /* example { */ // } */',
    'const parts=2u; var<private> sampleCount:u32;',
    '// fn separate { /* ',
    '@compute @workgroup_size(parts) fn test(){sampleCount=sample();}',
    'fn sample()->u32{return table[0];}',
    '@group(0) @binding(2) var<storage,read> table:array<u32>;',
    'fn unused()->u32{return 0u;}'
  ].join('\n')
  const probe=stageSources(snippet)('test')
  assert(!probe.includes('fn unused'))
  assert(probe.includes('sampleCount:u32;')&&probe.includes('const parts=')&&probe.includes('fn sample()')&&probe.includes('table:array'))
  const program=read('stage.wgsl')
  const resolve=stageSources(program)
  const roots=[...program.matchAll(/@(vertex|fragment|compute)\s+(?:@workgroup_size\([^)]*\)\s*)?fn\s+(\w+)/g)]
  assert(roots.length>=45)
  for(const [_,kind,name] of roots){
    const subset=resolve(name)
    assert(subset.includes('fn '+name+'('),name)
    assert.equal(subset.split('fn '+name+'(')[0].split('\n').length,program.split('fn '+name+'(')[0].split('\n').length)
    assert.equal((subset.match(/@(compute|vertex|fragment)\b/g)||[]).length,1,kind+' '+name)
  }
  console.log('WGSL dependencies and source line numbers checked for',roots.length,'entry points')
}
let geometry
vm.runInNewContext(read('sculpt.js').replace(/importScripts\('(pilot|pressure)\.js'\)/g,(_,n)=>read(n+'.js')),{
   postMessage:data=>{if(data.verts)geometry=data}
})
assert(geometry,'No mesh emitted')
const {verts,idx,links,common,polar,dial,pinned,drape,evaDrape,forehead,cranialField,roots,rootSteps,stitches,sleeves}=geometry
const count=verts.length/16
assert(links.length===4*count && links.every(id=>id<count),'invalid deformation neighbours')
assert(dial.i<pinned.i && pinned.i<idx.length,'pinned hair draw range')
assert(verts.every(Number.isFinite),'nonfinite vertex')
assert(idx.length%3===0&&idx.every(i=>i<count),'invalid index')
assert(roots.length%(4*(rootSteps+2))===0&&roots.every(Number.isFinite))
assert(sleeves.every(Number.isFinite)&&stitches.every(s=>s.length>0&&s.every(Number.isFinite)))
assert(forehead.length===64*145&&forehead.every(Number.isFinite))
assert(cranialField.length===145*73&&cranialField.every(x=>x>0&&Number.isFinite(x)))
for(let i=0;i<verts.length;i+=16){
  for(const j of [7,11])assert(Number.isInteger(verts[i+j])&&verts[i+j]>=0&&verts[i+j]<64)
  assert(verts[i+14]>=0&&verts[i+14]<=1)
  const normal2=verts[i+4]**2+verts[i+5]**2+verts[i+6]**2
  assert(Math.abs(normal2-1)<.0002,'invalid normal at '+i/16)
}
if(process.argv.includes('--cut')){
 // A nail moves as one shell on its distal phalanx. Even a 0.1 mm
 // split between the two sides is visible at the macro camera stop.
 const plates=new Map()
 for(let i=0;i<verts.length;i+=16){
   if(verts[i+3]!==25)continue
   const bone=verts[i+7],digit=verts[i+15]
   assert(i>=polar.v*16&&i<dial.v*16,'Nail outside the fingerless suit')
   assert.equal(verts[i+14],0,'Blended nail bends with the pad')
   if(!plates.has(bone))plates.set(bone,[])
   if(digit)plates.get(bone).push(verts.subarray(i,i+16))
 }
 assert.equal(plates.size,10,'Five distinct nail plates per hand')
 const distance=(a,b)=>Math.hypot(...[0,1,2].map(k=>a[k]-b[k]))
 for(const side of [0,22])for(const [i,key] of [8,11,14,17,19].entries()){
   const shell=plates.get(key+side)
   assert(shell&&shell.every(p=>Math.abs(p[15])===i+1),'Misregistered nail')
   // Free margin is the last plate sample for each transverse station.
   const top=shell.filter(p=>p[15]>0),under=shell.filter(p=>p[15]<0)
   const edge=surface=>new Map(surface.filter(p=>p[13]===1).map(p=>[p[12],p]))
   const face=edge(top),returnEdge=edge(under)
   assert(face.size>=16&&face.size===returnEdge.size,'Unequal edge subdivisions')
   for(const [u,a] of face){
     const b=returnEdge.get(u)
     assert(b&&distance(a,b)<.0001&&distance(a.subarray(4),b.subarray(4))<.001,'Split nail edge or normal')
   }
   const root=top.find(p=>p[12]===.5&&p[13]===0)
   const length=10*distance(root,face.get(.5))
   const width=10*distance(top.find(p=>p[12]===0),top.find(p=>p[12]===1))
   assert(length>10&&length<17&&length>width&&width>7.5,'Invalid nail dimensions in mm')
 }
 console.log('Ten rigid nail plates with matching edges and normals')
}
const patterns=[verts.subarray(polar.v*16,dial.v*16),verts.subarray(common.v*16,polar.v*16)]
fitFootwear(...patterns)
const surface=[drape,evaDrape]
for(const [eva,start,end] of [[0,common,polar],[1,polar,dial]]){
 const cloth=surface[eva]
 assert(cloth.length===81*75*2 && cloth.every(Number.isFinite),'invalid garment sample')
 for(let i=0;i<cloth.length;i+=2)assert(cloth[i]>=cloth[i+1],'inverted contact sample '+i)
 const triangles=(pinned.i+start.i-end.i)/3
 console.log(eva?'EVA':'Pilot',triangles,'mesh triangles,',triangles+GUIDES*FIBRES*SAMPLES*2+pinned.roots*rootSteps*2,'including loose hair')
}
const finite=v=>v&&v.every(Number.isFinite)
for(const eva of [false,true]){
 const response=garmentResponse()
 let samples=0
 for(let mode=0;mode<=(base.pathname.endsWith('/cut/')?9:8);mode++){
   const duration=mode===5?16:8
   for(let i=0;i<=duration*60;i++){
     const t=i/60
     const {bones,sole,features,breathing}=rig(t,mode,null,{},eva)
     assert(bones.length===1024&&finite(bones)&&finite(sole)&&finite(features))
     const lag=response(bones,mode,t,eva,breathing,1/60)
     assert(lag.length===24&&finite(lag))
     samples++
   }
 }
 console.log(samples,'poses with finite transforms, joint settings and garment response')
 const first=rig(0,6,undefined,{},eva).bones
 const last=rig(8,6,undefined,{},eva).bones
 for(const bone of [0,1,2,3,4,5,25,26,27,50,51,52,53,61,62]){
   const start=bone*16
   assert(first.slice(start,start+16).every((v,i)=>Math.abs(last[start+i]-v)<.0001),'loop discontinuity on '+bone)
 }
}
// The idle sequence loops every eight seconds under a longer performance.
// A planted sole should stay still through the turns and weight shifts in both.
if (base.pathname.endsWith('/cut/')) for(const eva of [false,true]){
 assert(idleSpan>=8)
 const first=rig(0,0,null,{},eva).bones
 let peak=0
 for(const live of [false,true]){
   for(let frame=0;frame<=(live?idleSpan:8)*60;frame++){
     const clock=frame/60
     const {bones:b}=rig(clock%8,0,null,{},eva,live?{clock}:undefined)
     for(let i=16*61;i<16*63;i++)peak=Math.max(peak,Math.abs(b[i]-first[i]))
   }
 }
 console.log(eva?'EVA':'Pilot','maximum boot transform change at rest',peak)
 assert(peak<.0001,'Drift under a planted boot at rest')
}
// Test the stereo projection on the finite cuff lens. Its active disc has
// a diameter of about 26 mm. The read includes a sweep across the scale.
if (base.pathname.endsWith('/cut/')) for(const eva of [false,true]){
 const local=(v,i,p)=>[0,1,2].map(j=>v[16*i+12+j]+p.reduce((a,x,k)=>a+x*v[16*i+4*k+j],0))
 const first=rig(0,9,null,{},eva).bones
 let err=0
 for(let frame=1;frame<=480;frame++){
   const t=frame/60
   const {bones:b,pose,fixation}=rig(t,9,null,{},eva)
   for(let k of [61,62]){
     const same=b.slice(k*16,k*16+16).every((x,i)=>Math.abs(x-first[k*16+i])<.0001)
     assert(same,'Drift under a planted boot during cuff check')
   }
   if(frame===480)assert(b.every((x,i)=>Math.abs(x-first[i])<.0001),'Cuff check does not loop')
   if(t<2.036||t>3.82)continue
   assert(fixation[0]===1)
   const screen=local(b,26,eva?[25.452,97.878,3.411]:[24.615,95.322,3.503])
   for(const side of [-1,1]){
     const to=local(b,2,[side*3.01,160.91,7.76]).map((v,j)=>screen[j]-v)
     const [x,y,z]=[32,36,40].map(k=>to.reduce((d,x,j)=>d+x*b[k+j],0))
     assert(z>19)
     const r=z/(36*1.78)
     err=Math.max(err,10*Math.hypot((pose[1]-side*fixation[1])*r-x,(pose[2]+1.251)*r+y))
   }
 }
 console.log(eva?'EVA':'Pilot','maximum gaze offset from dial centre (mm)',err.toFixed(2))
 assert(err<5,'Eyes missed the centre of the dial')
}
// Track the lowest material point of the tread against both the plane
// and the travel of the deck. A correct height alone misses a skating foot.
// When support changes, measure both the departing and arriving stations.
for(const walk of (process.argv.includes('--cut')?['original','refined','runway']:['original']))for(const eva of [false,true]){
 const skin=patterns[+eva]
 for(let j=0;j<2;j++){
   const samples=[]
   for(let i=0;i<skin.length;i+=16)if(skin[i+7]===61+j&&skin[i+14]===0&&skin[i+1]<4.3)samples.push([skin[i],skin[i+1],skin[i+2]])
   assert(samples.length>50,'Missing outsole samples')
   let peak=0,landing=Infinity,travelError=0
   let previous=new Float64Array(samples.length*2),current=new Float64Array(previous.length)
   let previousKey=-1
   const count=720
   for(let f=0;f<count;f++){
      const phase=f/count,t=(phase+(j?0:.5))/gaitCadence
      const {bones:b,sole,gaitSpeed,gaitSupport=.568}=rig(t,6,null,{},eva,null,walk)
      const k=(61+j)*16,flex=sole[j],start=sole[2],length=sole[3]
      let low=Infinity,index=0,key=0
      for(const p of samples){
        let [x,y,z]=p
        if(z>start&&flex>=1e-6){
          const d=z-start,run=Math.min(length,d),a=flex*run/length,r=length/flex
          const s=Math.sin(a),c=Math.cos(a)
          z=start+(r-y)*s+(d-run)*c
          y=r-(r-y)*c+(d-run)*s
        }
        // Match cutPosition after flexSole. Tread samples are below the
        // start of the shin blend, so the full rest offset applies.
        y-=shankRise
        const height=b[k+1]*x+b[k+5]*y+b[k+9]*z+b[k+13]
        if(height<low){low=height;key=index}
        current[index++]=b[k]*x+b[k+4]*y+b[k+8]*z+b[k+12]
        current[index++]=b[k+2]*x+b[k+6]*y+b[k+10]*z+b[k+14]+t*(gaitSpeed||0)
      }
      if(phase<=gaitSupport){
        peak=Math.max(peak,Math.abs(low))
        if(process.argv.includes('--cut')){
          assert(gaitSpeed>0&&gaitSupport>=.5&&gaitSupport<.65,'Missing step or double support')
          if(previousKey>=0){
            const slip=i=>Math.hypot(current[i]-previous[i],current[i+1]-previous[i+1])
            travelError+=Math.max(slip(key),slip(previousKey))
          }
        }
        previousKey=key
        const swap=previous
        previous=current
        current=swap
      }
      landing=Math.min(landing,low)
   }
   console.log(walk,eva?'EVA':'Pilot','boot',j,'max planted error (mm)',(10*peak).toFixed(4),'min clearance (mm)',(10*landing).toFixed(4))
   if(process.argv.includes('--cut')){
     console.log('Accumulated tread slip in stance (mm)',(travelError*10).toFixed(4))
     assert(travelError<.01,'Foot slide in loaded stance')
   }
   assert(peak<.006&&landing>-.015,'Ground contact error on boot '+j+' of '+(eva?'EVA':'Pilot')+' ('+peak+', '+landing+' cm)')
 }
}
console.log('Stride loops cleanly and both sets of boots contact the floor.')
for(const swept of [true,false]){
 const hair=createHair(swept,forehead,cranialField)
 for(const eva of [false,true]){
   const state={eva,mode:6,reseed:true,gravity:1}
   for(let frame=0;frame<114;frame++){
     if(frame===3)hair.blow(-1)
     if(frame===6){
       const grasp=14*NODES+18
       const p=Array.from(hair.positions.subarray(grasp*4,grasp*4+3))
       hair.grabAt(grasp,p);hair.move([p[0]-16,p[1]+8,p[2]])
     }
     if(frame===27)hair.release()
     if(frame===30)hair.brush(44*NODES+17,[.13,.16,.23])
     if(frame===45){state.mode=4;state.reseed=true}
     if(frame===68){state.mode=8;state.reseed=true}
     const time=state.mode===8?2.05+(frame-68)/60:frame/60
     const pose=rig(time,state.mode,null,{},eva)
     state.time=time
     const p=hair.advance(pose.bones,1/60,state,surface[+eva])
     assert(p.length===4*GUIDES*NODES && finite(p)&&finite(hair.buffer),'invalid hair position')
     assert(!state.reseed)
   }
 }
}
console.log('Both styles simulated on both outfits, including wind, dragging, release, brushing, Zero G and Tuck.')
