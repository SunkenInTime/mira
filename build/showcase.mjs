// Exercise the live and exported shot timeline. With --video, inspect the
// encoded file as well so an extra audio track fails the release check.
import assert from 'node:assert/strict'
import {cuts,cutAt,cutEnd,showFrame,reelLength} from '../cut/showcase.js'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {rig,gaitCadence} from '../cut/motion.js'

const fps=30
const smiles=[]
assert.equal(cuts[0].at,0)
assert.equal(cutAt(reelLength),cuts.length-1)
assert.equal(cutAt(-1),0)
assert.equal(new Set(cuts.map(x=>x.id)).size,cuts.length)
let prev=null,shut=0,walk=0,wind=0
for(const [i,{at,name,id}] of cuts.entries()){
 const end=cutEnd(i),f0=Math.round(at*fps),f1=Math.round(end*fps)
 assert.equal(f0/fps,at,name)
 assert.equal(f1/fps,end,name)
 assert.equal(cutAt(at),i,name)
 assert.equal(cutAt(end-1e-6),i,name)
 for(let f=f0;f<f1;f++){
   const t=(f+.5)/fps
   const a=showFrame(t,4/5,prev)
   assert.equal(a.reseed,f===f0,name)
   assert(!a.eva&&a.screening&&a.dt>=0&&a.dt<.034)
   const fresh=showFrame(t,4/5)
   for(const key of ['at','time','dist','fov','angle','light','eva','expression']){
     assert.deepEqual(a[key],fresh[key],name+' seek '+key)
   }
   for(const ar of [.45,.8,1,1.72,2.2]){
     const b=showFrame(t,ar)
     assert([...b.at,b.angle,b.pitch,b.light,b.exposure,b.fov,b.dist,b.time].every(Number.isFinite),name)
     assert(b.fov>0&&b.fov<2&&b.dist>2)
   }
   const pose=rig(a.time,a.mode,null,a.expression,a.eva,a.presence,a.walk)
   if(id==='wink'){
     if(Math.abs(pose.wink)>.86)shut++
     smiles.push([pose.pose[3],pose.features[0],pose.features[1]])
   }
   if(id==='runway'&&pose.gaitSpeed>0)walk++
   wind=Math.max(wind,Math.abs(a.air))
   prev=t
 }
}
const entry=showFrame(9.6,1),exit=showFrame(16.2-1e-8,1)
assert(Math.abs(entry.angle-exit.angle-2*Math.PI)<1e-6,'One complete orbit')
assert(!cuts.some(c=>c.id==='cuff'))
assert(shut>5&&shut<23,'Brief wink')
const [corners,jaw,cheek]=smiles.at(-1)
assert(corners>.45&&jaw<.06&&cheek>.12,'Carry a smaller smile into the iris cut')
for(let i=Math.floor(smiles.length*.54);i<smiles.length;i++)
 assert(smiles[i-1][0]-smiles[i][0]<.026,'Do not drop the smile between exposures')
assert.equal(walk,198)
assert(wind>1,'Hair moves')
const steps = t=>Math.floor(t*gaitCadence*2)
assert.equal(steps(exit.time)-steps(entry.time),10,'Ten steps during the orbit')
assert(showFrame(1,.8,2).reseed)
assert(showFrame(20,.8,18).reseed)
assert(showFrame(4,.8).light<0&&showFrame(5.14,.8).light>0)

console.log(cuts.length+' shots, '+fps*reelLength+' exposures, five aspects, '+shut+' wink frames')

if(process.argv.includes('--video')){
 const file=fileURLToPath(new URL('./Mira-Showreel.mp4',import.meta.url))
 const {streams}=JSON.parse(execFileSync('ffprobe',[
   '-v','error','-show_streams','-of','json',file
 ],{encoding:'utf8',windowsHide:true}))
 assert.deepEqual(streams.map(s=>s.codec_type),['video'],'Expected only a video track')
 const [v]=streams
 assert.equal(v.codec_name,'h264')
 assert.deepEqual([v.width,v.height],[1080,1350])
 assert.equal(v.avg_frame_rate,fps+'/1')
 assert.equal(Number(v.nb_frames),fps*reelLength)
 assert.equal(Number(v.duration),reelLength)
 console.log('Verified silent portrait MP4')
}
