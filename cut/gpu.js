import {aimIdle} from './presence.js'
import {fieldImages,makeDistrict} from './district.js'
import {shankRise,rig,jointFrame,garmentResponse,fitFootwear,camera,plus,scale,unit} from './motion.js'
import {createHair,GUIDES,NODES,FIBRES,SAMPLES} from './hair.js'
// Store each rigid transform as a unit dual quaternion as well as a
// matrix. The sign choice in the vertex shader puts both on one arc.
function jointPalette(target,bones){
 const start=56+64*16+16
 for(let j=0;j<64;j++){
   const i=16*j,m=(col,row)=>bones[i+4*col+row]
   let q=[0,0,0,0],tr=m(0,0)+m(1,1)+m(2,2)
   if(tr>0){
     let t=Math.sqrt(tr+1)*2
     q=[(m(1,2)-m(2,1))/t,(m(2,0)-m(0,2))/t,(m(0,1)-m(1,0))/t,t*.25]
   }else{
     const a=m(0,0)>m(1,1)?(m(0,0)>m(2,2)?0:2):(m(1,1)>m(2,2)?1:2)
     const b=(a+1)%3,c=(a+2)%3,t=2*Math.sqrt(1+m(a,a)-m(b,b)-m(c,c))
     q[a]=.25*t;q[b]=(m(a,b)+m(b,a))/t;q[c]=(m(a,c)+m(c,a))/t;q[3]=(m(b,c)-m(c,b))/t
   }
   const [x,y,z,w]=q,tx=m(3,0)*.5,ty=m(3,1)*.5,tz=m(3,2)*.5
   target.set([x,y,z,w,tx*w+ty*z-tz*y,ty*w+tz*x-tx*z,tz*w+tx*y-ty*x,-tx*x-ty*y-tz*z],start+j*8)
 }
}
// Start one small pool per viewer. The head worker also assembles the
// final stream in a fixed order. Put the multi-megabyte typed arrays in
// the transfer lists so no garment is cloned through the main thread.
function atelier(workers,file,notify){
 const work=name=>{
   const w=new Worker(file,{name})
   workers.push(w)
   const done=new Promise((resolve,reject)=>{
     w.onerror=e=>reject(Error(name+' · '+e.message))
     w.onmessageerror=()=>reject(Error('Could not read '+name+' geometry'))
     w.onmessage=({data})=>{
       if(data.progress){notify(data.progress);return}
       w.terminate()
       resolve(data)
     }
   })
   return {w,done}
 }
 const model=work('Mira')
 const cuts=['EVA','Pilot'].map(name=>work(name).done)
 const feed=Promise.all(cuts).then(suits=>{
   const buffers=suits.flatMap(piece=>Object.values(piece)
     .filter(ArrayBuffer.isView).map(a=>a.buffer))
   model.w.postMessage(suits,buffers)
 })
 return Promise.all([model.done,feed]).then(([result])=>result)
}

export async function init(canvas,notify=()=>{},ultra=false){
 if(!navigator.gpu)throw Error('WebGPU is unavailable. Open this link in an up-to-date browser with hardware acceleration on.')
 const workers=[]
 const file='sculpt.js'
 try{
   const geometry=atelier(workers,file,notify)
   const landscape=fieldImages()
   const pigment=(async()=>createImageBitmap(await (await fetch('mira.png')).blob()))()
   const source=(async()=>await (await fetch('stage.wgsl')).text())()
   const res=await Promise.all([studioView(canvas,geometry,pigment,source,notify,ultra,landscape),landscape,geometry,pigment,source])
   return res[0]
 }finally{
   for(const w of workers)w.terminate()
   if(file.startsWith('blob:'))URL.revokeObjectURL(file)
 }
}

// Give each WebGPU pass only the WGSL it uses. Some drivers translate
// the entire module for each pipeline, even for a six-line filter.
// This recognises the top-level declarations in stage.wgsl. WGSL has
// no quoted strings. Comments may nest and may contain braces.
// Keep dependencies in source order and preserve diagnostic line numbers.
export function stageSources(code){
 const blocks=[],globals=[],byName=new Map()
 let start=0,level=0,comment=0,line=false,words=new Set()
 let head='',name='',addr=false,stage=false
 for(const {0:t,index} of code.matchAll(/\/\/|\/\*|\*\/|\n|@[A-Za-z_]\w*|[{};<>]|[A-Za-z_]\w*/g)){
   if(t==='\n'){line=false;continue}
   if(line)continue
   if(t==='/*'){comment++;continue}
   if(t==='*/'){comment--;continue}
   if(comment)continue
   if(t==='//'){line=true;continue}
   if(t==='@vertex'||t==='@fragment'||t==='@compute')stage=true
   if(t==='{')level++
   else if(t==='}')level--
   else if(t==='<'||t==='>')addr=t==='<'
   else if(t!==';'){
     if(!level&&!name){
       if(head&&!addr)name=t
       else if(/^(fn|struct|alias|var|const|override)$/.test(t))head=t
     }
     words.add(t)
   }
   if(level||t!==';'&&t!=='}')continue
   const part=code.slice(start,index+1)
   const block={part,words,stage,blank:'\n'.repeat(part.split('\n').length-1)}
   blocks.push(block)
   if(name)byName.set(name,block)
   else globals.push(block)
   start=index+1
   words=new Set()
   head=name=''
   addr=false
   stage=false
 }
 return entryPoint=>{
   if(!byName.has(entryPoint)||level||comment)return code
   const needed=new Set()
   function include(block){
     if(!block||needed.has(block))return
     needed.add(block)
     // Names such as "back" also occur as local variables. WGSL
     // entry points cannot be called from another entry point.
     for(const word of block.words){
       const next=byName.get(word)
       if(next&&!next.stage)include(next)
     }
   }
   globals.forEach(include)
   include(byName.get(entryPoint))
   return blocks.map(b=>needed.has(b)?b.part:b.blank).join('')
 }
}

async function studioView(canvas,geometry,pigment,source,notify,ultra,landscape){
 const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'})
 if(!adapter)throw Error('No WebGPU adapter found. Enable graphics acceleration in your browser.')
 let dev=await adapter.requestDevice()
 dev.onuncapturederror=e=>window.problem(e.error)
 dev.lost.then(e=>{if(e.reason!=='destroyed')window.problem(Error('GPU connection lost. Reload to restart. '+e.message))})
 // Release the device when leaving the viewer. A cached document
 // can resume on its existing device.
 const release=e=>{if(!e.persisted){dev.destroy();window.removeEventListener('pagehide',release)}}
 window.addEventListener('pagehide',release)
 const context=canvas.getContext('webgpu'),format=navigator.gpu.getPreferredCanvasFormat()
 context.configure({device:dev,format,alphaMode:'opaque'})
 const code=await source
 const sizes=`const shankRise=${shankRise.toFixed(5)}; const guideCount=${GUIDES}u; const pointsPerCurve=${NODES}u; const fibresPerCurve=${FIBRES}u; const curveSteps=${SAMPLES}u;`
 const sourceFor=stageSources(code.replace('/*guide_constants*/',sizes))
 const modules=new Map()
 function entry(entryPoint){
   let module=modules.get(entryPoint)
   if(!module){
     module=dev.createShaderModule({label:entryPoint,code:sourceFor(entryPoint)})
     modules.set(entryPoint,module)
   }
   return {module,entryPoint}
 }
 const vertex={...entry('vs'),buffers:[{arrayStride:64,attributes:[0,1,2,3].map(i=>({shaderLocation:i,offset:16*i,format:'float32x4'}))}]}
 const depthStencil={format:'depth32float',depthCompare:'less',depthWriteEnabled:true}
 const maxBlend={operation:'max',srcFactor:'one',dstFactor:'one'}
 const multisample={count:4}
 const idTarget={format:'r16uint'},skipId={...idTarget,writeMask:0}
 const [
   measureFibres,packFibres,lidPipe,pipe,shadow,studio,hairPipe,feather,hairShadow,attenuate,
   postPipe,shadePipe,skinPipe,joinPipe,sampleFold,shapeFold,fitFold,framePipe,seamPipe,detailPipe,
   depositLight,receiveLight,diffuseLight,combLight,exposeFilm,resolveFilm,mirrorPipe,solveFace,
   lensPipe,growIris,downsampleIris,prime,dress,contactPipe,marchX,marchY,facePipe,across,down,readPipe
 ]=await Promise.all([
 ...['measureFibres','packFibres'].map(entryPoint=>dev.createComputePipelineAsync({layout:'auto',compute:entry(entryPoint)})),
 dev.createRenderPipelineAsync({layout:'auto',vertex:{...vertex,...entry('lidProject')},
   fragment:{...entry('lidSilhouette'),targets:[]},depthStencil}),
 dev.createRenderPipelineAsync({layout:'auto',vertex,fragment:{...entry('pickFS'),targets:[{format},idTarget]},depthStencil:{...depthStencil,depthCompare:"less-equal"},multisample}),
 dev.createRenderPipelineAsync({layout:'auto',vertex:{...vertex,...entry('caster')},depthStencil:{...depthStencil,depthBias:22,depthBiasSlopeScale:1.3}}),
 dev.createRenderPipelineAsync({layout:'auto',vertex:entry('back'),fragment:{...entry('studio'),targets:[{format},skipId]},depthStencil:{...depthStencil,depthWriteEnabled:false},multisample}),
 dev.createRenderPipelineAsync({layout:'auto',vertex:entry('strandVS'),fragment:{...entry('strandFS'),targets:[{format},idTarget]},depthStencil,multisample}),
 dev.createRenderPipelineAsync({layout:'auto',vertex:entry('fringeVS'),
   fragment:{...entry('fringeFS'),targets:[{format,blend:{
     color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},
     alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}
   }},skipId]},depthStencil:{...depthStencil,depthWriteEnabled:false},multisample}),
 dev.createRenderPipelineAsync({layout:'auto',vertex:entry('strandDepth'),depthStencil}),
 dev.createRenderPipelineAsync({layout:'auto',vertex:entry('opacityVS'),
   fragment:{...entry('opacityFS'),targets:[{format:'rgba8unorm',blend:{
     color:{srcFactor:'zero',dstFactor:'one-minus-src'},alpha:{srcFactor:'zero',dstFactor:'one-minus-src-alpha'}
   }}]}}),
 dev.createRenderPipelineAsync({layout:"auto",vertex:entry('back'),fragment:{...entry('grade'),targets:[{format}]}}),
 dev.createRenderPipelineAsync({layout:"auto",vertex:entry('back'),fragment:{...entry('obscurance'),targets:[{format:'rg16float'}]}}),
 dev.createComputePipelineAsync({layout:'auto',compute:entry('tailor')}),
 dev.createComputePipelineAsync({layout:'auto',compute:entry('armholes')}),
 ...['sampleFold','shapeFold','fitFold'].map(entryPoint=>dev.createComputePipelineAsync({layout:'auto',compute:entry(entryPoint)})),
 dev.createComputePipelineAsync({layout:'auto',compute:entry('sectionFrames')}),
 dev.createComputePipelineAsync({layout:'auto',compute:entry('layWelts')}),
 dev.createRenderPipelineAsync({layout:'auto',
   vertex:{...entry('bristleVS'),buffers:[{arrayStride:16,stepMode:'instance',
     attributes:[{shaderLocation:0,offset:0,format:'uint32x4'}]}]},
   fragment:{...entry('bristleFS'),targets:[{format,blend:{
     color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},
     alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}
   }},skipId]},depthStencil:{...depthStencil,depthWriteEnabled:false},multisample}),
 ...['deposit','receiveLight','diffuseLight','combLight'].map(entryPoint=>dev.createComputePipelineAsync({layout:'auto',compute:entry(entryPoint)})),
 dev.createRenderPipelineAsync({layout:'auto',vertex:entry('back'),fragment:{...entry('exposeFilm'),targets:[{
    format:'rgba16float',blend:{color:{srcFactor:'one',dstFactor:'one'},alpha:{srcFactor:'one',dstFactor:'one'}}
 }]}}),
 dev.createRenderPipelineAsync({layout:'auto',vertex:entry('back'),fragment:{...entry('resolveFilm'),targets:[{format}]}}),
 // A second view beneath the floor reverses the winding. Shade the
 // same moving boot and calf geometry directly into a linear target.
 dev.createRenderPipelineAsync({layout:'auto',vertex,primitive:{frontFace:'cw'},
   fragment:{...entry('fs'),targets:[{format:'rgba16float'}]},depthStencil}),
 dev.createComputePipelineAsync({layout:'auto',compute:entry('animateSkin')}),
 dev.createRenderPipelineAsync({layout:'auto',
   vertex:{...entry('lashMirrorVS'),buffers:[{arrayStride:16,stepMode:'instance',
     attributes:[{shaderLocation:0,offset:0,format:'uint32x4'}]}]},
   fragment:{...entry('lashMirrorFS'),targets:[{format:'rgba8unorm',blend:{
     color:{srcFactor:'zero',dstFactor:'one-minus-src'},alpha:{srcFactor:'zero',dstFactor:'one-minus-src-alpha'}
   }}]}}),
 ...['growIris','filterIris'].map(entryPoint=>dev.createComputePipelineAsync({layout:'auto',compute:entry(entryPoint)})),
 dev.createRenderPipelineAsync({layout:"auto",vertex:entry('preZ'),fragment:{...entry('depthMask'),targets:[{format,writeMask:0},skipId]},depthStencil,multisample}),
 dev.createRenderPipelineAsync({layout:"auto",vertex:{...vertex,...entry('suitVS')},fragment:{...entry('suitFS'),targets:[{format},idTarget]},depthStencil:{...depthStencil,depthCompare:"less-equal"},multisample}),
 dev.createRenderPipelineAsync({layout:'auto',vertex:entry('contactVS'),
     fragment:{...entry('contactFS'),targets:[{format:'rgba16float',blend:{color:maxBlend,alpha:maxBlend}}]}}),
   ...['fieldX','fieldY'].map(entryPoint=>dev.createComputePipelineAsync({layout:'auto',compute:entry(entryPoint)})),
 dev.createRenderPipelineAsync({layout:'auto',vertex:entry('faceFieldVS'),
     fragment:{...entry('contactFS'),targets:[{format:'rgba16float',blend:{color:maxBlend,alpha:maxBlend}}]}}),
   ...['contourX','contourY'].map(entryPoint=>dev.createComputePipelineAsync({layout:'auto',compute:entry(entryPoint)})),
 dev.createComputePipelineAsync({layout:'auto',compute:entry('readControls')})
 ]).catch(async error=>{
   for(const [name,module] of modules){
     const messages=(await module.getCompilationInfo()).messages
     const msg=messages.find(m=>m.type==='error')
     if(msg)throw Error(name+' · stage.wgsl '+msg.lineNum+' '+msg.message)
   }
   throw error
 })
 const soft=garmentResponse()
 const eyeTable=176*4, lipTable=161*4
 const frameFloats=56+64*16+16+64*8+4+4+6*4
 // The final two floats hold the upper and lower resting offsets.
 // Round the scene to a complete vec4 for the WGSL struct alignment.
 const contactOffset=frameFloats+lipTable+eyeTable+8
 const uniforms=new Float32Array(contactOffset+16)
 const data=uniforms.subarray(0,frameFloats)
 const ubo=dev.createBuffer({size:uniforms.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
 const tex=(source,filtered=false)=>{
   // Printed markings are minified across a wide range of distances.
   // Filter once at startup so thin lines survive grazing angles.
   let mipLevelCount=filtered?1+Math.floor(Math.log2(Math.max(source.width,source.height))):1
   let texture=dev.createTexture({size:[source.width,source.height],format:'rgba8unorm',mipLevelCount,
     usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT})
   for(let mipLevel=0;mipLevel<mipLevelCount;mipLevel++){
     dev.queue.copyExternalImageToTexture({source},{texture,mipLevel},[source.width,source.height])
     if(mipLevel+1<mipLevelCount){
       let tile=document.createElement('canvas')
       tile.width=Math.max(1,source.width>>1);tile.height=Math.max(1,source.height>>1)
       tile.getContext('2d').drawImage(source,0,0,tile.width,tile.height)
       source=tile
     }
   }
   return texture.createView()
 }
 const tags=document.createElement('canvas');tags.width=2048;tags.height=1600
 const pen=tags.getContext('2d')
 const ink='#111924',chalk='#edece2',red='#f36426',brass='#c69464',pulse='#8aeee9'
 const box=(x,y,w,h,c)=>{pen.fillStyle=c;pen.fillRect(x,y,w,h)}
 const type=(x,y,string,style,c=chalk)=>{pen.fillStyle=c;pen.font=style;pen.fillText(string,x,y)}
 const circle=(x,y,r,c,w=0)=>{
   pen.beginPath();pen.arc(x,y,r,0,2*Math.PI)
   if(w){pen.strokeStyle=c;pen.lineWidth=w;pen.stroke()}
   else{pen.fillStyle=c;pen.fill()}
 }
 box(0,0,2048,1600,ink)
 box(0,0,1024,400,'#df6126')
 type(42,292,'08','900 259px Arial',ink)
 type(369,146,'F L I G H T','bold 66px monospace',ink)
 box(872,81,92,71,ink)
 type(891,139,'A','900 68px Arial',chalk)
 for(let i=0;i<42;i++)box(371+14*i,191,3+(i*i+i*5+1)%8,76,ink)
 box(41,312,923,8,ink)
 type(143,640,'M. VALE','bold 158px Arial')
 type(146,719,'O R B I T A L    /   E V A','bold 45px monospace')
 // Embroidered squadron badges. Each is drawn in its own circular die.
 for(let i=0;i<2;i++){
   let x=1280+i*512,y=256
   pen.save();pen.translate(x,y)
   circle(0,0,245,'#0b252d')
   circle(0,0,239,brass,8);circle(0,0,225,ink,9);circle(0,0,178,chalk,3)
   for(let j=0;j<48;j++){
     pen.rotate(Math.PI/24)
     box(-2,188,4,j%6?14:23,j%6?brass:chalk)
   }
   if(i==0){
     circle(0,0,111,chalk,15);circle(0,0,27,chalk)
     pen.rotate(-.714)
     pen.beginPath();pen.ellipse(0,0,195,57,0,0,Math.PI*2)
     pen.strokeStyle=red;pen.lineWidth=14;pen.stroke()
     circle(166,-30,22,chalk);circle(-104,65,12,pulse)
   }else{
     type(-112,44,'08','900 192px Arial',chalk)
     box(-79,-106,157,15,red);box(-63,83,126,6,brass)
   }
   pen.restore()
 }
 // Heated transfer on the breast yoke, woven strip on the lower leg.
 box(1034,520,1004,272,'#0c1c23')
 box(1077,582,80,146,red)
 for(let i=0;i<3;i++)box(1075,596+i*44,85,9,ink)
 type(1208,716,'M. VALE','bold 171px Arial')
 box(0,801,1024,358,'#deded8')
 type(56,982,'ORBITAL','900 154px Arial',ink)
 type(61,1094,'LS   /   08     SERVICE PORT','bold 53px monospace',ink)
 for(let i=0;i<4;i++)box(817+i*37,867,21,114,i===3?red:ink)
 // Register the physical display legends separately from the moving
 // indications. Leave a gutter around each chart for mip filtering.
 for(let side=0;side<2;side++){
   const x=1033+side*512,y=812
   box(x-6,y-6,504,782,'#021018')
   type(x+39,y+82,side?'ATT':'AIR','bold 74px Arial',chalk)
   for(let j=0;j<4;j++)box(x+336+j*30,y+66-9*j,16,15+9*j,pulse)
   box(x+39,y+113,414,3,'#54808a')
   box(x+39,y+557,414,3,'#54808a')
   type(x+39,y+624,side?'BANK':'FLOW','bold 49px Arial','#9fbec6')
   if(!side){
     type(x+157,y+385,'O₂','bold 127px Arial',chalk)
     for(let j=0;j<12;j++)box(x+303+13*j,y+595,5,18,j>8?brass:'#487277')
   }
 }
 // One row of outlined digits for instantaneous attitude readouts.
 box(0,1169,1024,431,'#021018')
 for(let i=0;i<13;i++){
   pen.font='bold 112px Arial';pen.textAlign='center'
   type(41+78*i,1292,'0123456789+-°'[i],pen.font,'#dcfffb')
   pen.textAlign='start'
 }
 // The lower-left corner is a ceramic transfer, separate from the
 // pictograms and the numerals sampled by the instrument glass.
 box(0,1321,1024,279,'#0d171c')
 const nickel='#d6d6c7'
 box(32,1353,13,204,red)
 type(68,1544,'08','900 224px Arial',nickel)
 box(363,1359,4,192,'#657c84')
 type(398,1431,'ORBITAL','bold 89px Arial',chalk)
 box(855,1367,121,62,'#ba743e')
 type(874,1415,'FL','900 45px monospace',ink)
 type(404,1493,'MV   0732    /    PILOT','bold 41px monospace',nickel)
 for(let i=0;i<52;i++)box(404+i*11,1511,3+(i*i+3*i+1)%7,36,i%9===8?brass:'#a9b9be')
 const scan=await pigment
 const portrait=tex(scan)
 scan.close()
 const shadowTex=dev.createTexture({size:[3072,3072],format:'depth32float',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}).createView()
 const bind=(pipeline,res=[])=>dev.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{buffer:ubo},...res].map((resource,binding)=>({resource,binding}))})
 const atlasView=tex(tags,true)
 const mapRes=1536
 const map=format=>dev.createTexture({size:[mapRes,mapRes],format,usage:
   GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}).createView()
 const fibreStart=map('depth32float'),fibreLight=map('rgba8unorm')
 const fibreShadow=[{binding:16,resource:fibreStart},{binding:17,resource:fibreLight}]
 const floorSampler=dev.createSampler({magFilter:'linear',minFilter:'linear'})
 const floorShadow=dev.createSampler({compare:'less-equal',minFilter:'linear',magFilter:'linear'})
 const district=makeDistrict(dev,await landscape)
 const makeSky=view=>dev.createBindGroup({layout:studio.getBindGroupLayout(0),entries:[
   ...district,{binding:3,resource:floorSampler},{binding:21,resource:view},
   {binding:0,resource:{buffer:ubo}},{binding:4,resource:shadowTex},...fibreShadow,
   {binding:5,resource:floorShadow}
 ]})
 const {lidData,borderData,profileRows,stations,cranialField,forehead,bristles,stitches,sleeves,verts,idx,common,polar,dial,drape,evaDrape,links,pinned,roots,rootSteps}=await geometry
 uniforms.set(lidData,frameFloats+lipTable)
 uniforms.set(borderData,data.length)
 notify('Setting lights')
 const grooms=[createHair(true,forehead,cranialField),createHair(false,forehead,cranialField)],strands=GUIDES*FIBRES
 fitFootwear(verts.subarray(polar.v*16,dial.v*16),verts.subarray(common.v*16,polar.v*16))
 const rootCount=roots.length/((rootSteps+2)*4)
 const cap=common.looseCap
 const batch=[[0,cap.roots],...cap.temples,[pinned.roots,rootCount-pinned.roots]]
 const pinnedHairs=batch.reduce((sum,range)=>sum+range[1],0)
 if(rootSteps*2>SAMPLES||!Number.isInteger(rootCount))throw Error("Invalid fibre data")
 const guideBytes=grooms[0].buffer.byteLength
 const guideBuffer=dev.createBuffer({size:guideBytes+forehead.byteLength+roots.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST})
 // The rigid, short fibres occupy the immutable tail of this buffer.
 dev.queue.writeBuffer(guideBuffer,guideBytes,forehead)
 dev.queue.writeBuffer(guideBuffer,guideBytes+forehead.byteLength,roots)
 // The contact field is small and independent of screen resolution.
 const fieldSize=[256,288]
 const heights=dev.createTexture({size:fieldSize,format:'rgba16float',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT}).createView()
 const slab=()=>dev.createTexture({size:fieldSize,format:'rgba16float',usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING}).createView()
 const lateral=slab(),support=slab(),supportMap=[{binding:22,resource:support},
   {binding:23,resource:dev.createSampler({minFilter:'linear',magFilter:'linear'})}]
 const march=[[marchX,heights,lateral],[marchY,lateral,support]].map(([pipe,src,dst])=>[
   pipe,dev.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[{binding:22,resource:src},{binding:24,resource:dst}]})
 ])
 // Project the live skin into its own chart. This is independent of
 // camera position and of the colour and shadow maps.
 const faceSize=[320,320]
 const profile=usage=>dev.createTexture({size:faceSize,format:'rgba16float',usage:GPUTextureUsage.TEXTURE_BINDING|usage}).createView()
 const rawFace=profile(GPUTextureUsage.RENDER_ATTACHMENT)
 const faceTemp=profile(GPUTextureUsage.STORAGE_BINDING),skinFace=profile(GPUTextureUsage.STORAGE_BINDING)
 supportMap.push({binding:25,resource:skinFace})
 const contour=[[across,rawFace,faceTemp],[down,faceTemp,skinFace]].map(([pipe,src,dst])=>[
   pipe,dev.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[{binding:22,resource:src},{binding:24,resource:dst}]})
 ])
 const capGrid=[16,24,24]
 const capProbe=()=>dev.createTexture({dimension:'3d',size:capGrid,format:'rgba16float',
   usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING}).createView()
 const capVisibility=capProbe(),capEnergy=capProbe()
 const localLight=dev.createBuffer({size:GUIDES*NODES*32,usage:GPUBufferUsage.STORAGE})
 // Preserve every curve in the simulation and the light passes. Only
 // the camera may cull a span. A depth jump during a camera cut needs
 // fresh visibility, which is generated before the draw on this frame.
 const pieces=SAMPLES/8
 if(!Number.isInteger(pieces)||SAMPLES>=64||FIBRES>256)throw Error('Invalid span layout')
 const masks=dev.createBuffer({size:(strands+GUIDES)*4,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST})
 const seen=dev.createBuffer({size:(5+strands*pieces)*4,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.INDIRECT})
 const measureBind=dev.createBindGroup({layout:measureFibres.getBindGroupLayout(0),entries:[
    {binding:0,resource:{buffer:ubo}},{binding:6,resource:{buffer:guideBuffer}},...supportMap,
    {binding:50,resource:{buffer:masks}}]})
 const packBind=dev.createBindGroup({layout:packFibres.getBindGroupLayout(0),entries:[
    {binding:50,resource:{buffer:masks}},{binding:51,resource:{buffer:seen}}]})
 function cameraFibres(encoder){
   encoder.clearBuffer(masks,strands*4,GUIDES*4)
   const pass=encoder.beginComputePass()
   pass.setPipeline(measureFibres);pass.setBindGroup(0,measureBind)
   pass.dispatchWorkgroups(strands)
   pass.setPipeline(packFibres);pass.setBindGroup(0,packBind)
   pass.dispatchWorkgroups(GUIDES)
   pass.end()
 }
 const makeBind=(p,lit)=>dev.createBindGroup({layout:p.getBindGroupLayout(0),entries:[
 {binding:0,resource:{buffer:ubo}},{binding:6,resource:{buffer:guideBuffer}},...supportMap,
 ...(lit?[{binding:52,resource:{buffer:seen}},{binding:40,resource:capVisibility},{binding:41,resource:capEnergy},{binding:37,resource:{buffer:localLight}},...fibreShadow,{binding:4,resource:shadowTex},{binding:5,resource:dev.createSampler({compare:'less-equal',magFilter:'linear',minFilter:'linear'})}]:[])]})
 const hairBind=makeBind(hairPipe,true),hairLight=makeBind(hairShadow,false)
 const featherBind=makeBind(feather,true)
 const attenuation=dev.createBindGroup({layout:attenuate.getBindGroupLayout(0),entries:[
   {binding:0,resource:{buffer:ubo}},{binding:6,resource:{buffer:guideBuffer}},...supportMap,fibreShadow[0]
 ]})
 const edges=[]
 for(let n=0;n<SAMPLES;n++){let j=n*2;edges.push(j,j+1,j+3,j,j+3,j+2)}
 const strip=upload(new Uint32Array(edges),GPUBufferUsage.INDEX)
 // Keep counts, not CPU copies of the transferred mesh, in the frame closure.
 const vertexCount=verts.length/16,indexCount=idx.length
 // Pack the expression surface behind the active flight suit. A single
 // read-only view serves the lighting, contact, shadow and camera passes.
 const cloth=dev.createBuffer({size:(Math.max(dial.v-polar.v,polar.v-common.v)+common.skin)*16,
   usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC})
 // Optional cross-sections. Copy only the pattern rows and two outsole
 // outlines. The map is asynchronous, so the render loop never waits for it.
 const samples=[],bytes=stations.map(rows=>16*rows.reduce((v,r)=>v+r.count,0))
 let ticket=0
 function readSections(encoder,eva,begin,mode,still,bones,links){
   let slot=samples.find(x=>!x.busy)
   if(!slot){
     if(samples.length>=2&&!still)return
     const gpu=dev.createBuffer({size:Math.max(...bytes),usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
     slot={gpu};samples.push(slot)
   }
   slot.busy=true
   const rows=stations[+eva],id=++ticket,vp=data.slice(0,16)
   const pelvis=bones.slice(0,3),soleUp=[61,62].map(k=>bones.slice(16*k+4,16*k+7))
   let offset=0
   for(const row of rows){
     encoder.copyBufferToBuffer(cloth,(row.start-begin)*16,slot.gpu,offset,row.count*16)
     offset+=row.count*16
   }
   return async()=>{
     try{
       await slot.gpu.mapAsync(GPUMapMode.READ,0,offset)
       const coords=new Float32Array(slot.gpu.getMappedRange(0,offset).slice(0))
       slot.gpu.unmap()
       return {rows,coords,vp,mode,eva,id,pelvis,soleUp,rig:links?bones:null,shankRise}
     }finally{slot.busy=false}
   }
 }
 let lastSuit,lastCrop,lastSteps
 function countMesh(eva,crop,steps){
 const drawn=crop?0:strands,short=crop?pinnedHairs:pinned.roots
 let omitted=eva?polar:common,end=eva?dial:polar
 if(document.getElementById('tris')){
 document.getElementById('strands').textContent=drawn.toLocaleString('en-US')
 document.getElementById('tris').textContent=(((crop?indexCount-cap.end+cap.i:pinned.i)+omitted.i-end.i)/3+drawn*SAMPLES*2+short*steps*2).toLocaleString('en-US')
 document.getElementById('verts').textContent=((crop?vertexCount-cap.verts:pinned.v)+omitted.v-end.v+drawn*(SAMPLES+1)*2+short*(steps+1)*2).toLocaleString('en-US')
 }
 }
 function upload(a,usage){let b=dev.createBuffer({size:a.byteLength,usage,mappedAtCreation:true});new a.constructor(b.getMappedRange()).set(a);b.unmap();return b}
 const vbo=upload(verts,GPUBufferUsage.VERTEX|GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST),ibo=upload(idx,GPUBufferUsage.INDEX)
 // A single frame can switch between two full geometric profiles even
 // during a blink or a smile. No texture, camera or simulation reset.
 const profileSize=profileRows.reduce((size,[,row])=>size+row.length,0)
 const profileData=new Float32Array(2*profileSize)
 let cursor=0,showOriginal=false
 const copies=profileRows.map(([at,row])=>{
   profileData.set(row,cursor)
   profileData.set(verts.subarray(at,at+row.length),profileSize+cursor)
   const copy={offset:cursor*4,vertex:at*4,length:row.byteLength}
   cursor+=row.length
   return copy
 })
 const profiles=upload(profileData,GPUBufferUsage.COPY_SRC)
 const armGuides=upload(sleeves,GPUBufferUsage.STORAGE)
 const neighbors=upload(links,GPUBufferUsage.STORAGE)
 const group=(pipeline,bindings)=>dev.createBindGroup({layout:pipeline.getBindGroupLayout(0),
   entries:bindings.map(([binding,buffer])=>({binding,resource:{buffer}}))})
 // Expose two aligned read-only windows into a single vertex buffer.
 // Keep each under the WebGPU baseline 128 MiB storage binding limit.
 const page=Math.floor(verts.byteLength/512)*256
 const pattern=[{binding:9,resource:{buffer:vbo,size:page}},
                {binding:14,resource:{buffer:vbo,offset:page}}]
 const skinGroup=dev.createBindGroup({layout:skinPipe.getBindGroupLayout(0),
   entries:[{binding:0,resource:{buffer:ubo}},...pattern,{binding:11,resource:{buffer:cloth}},{binding:18,resource:{buffer:armGuides}}]})
 const expressionGroup=dev.createBindGroup({layout:solveFace.getBindGroupLayout(0),
   entries:[{binding:0,resource:{buffer:ubo}},...pattern,{binding:11,resource:{buffer:cloth}}]})
 const join=group(joinPipe,[[0,ubo],[11,cloth],[18,armGuides]])
 const sleeveGroups=[2,0].map(i=>Math.ceil(Math.max(...[i,i+1].map(s=>sleeves[(s+7)*4+2]*sleeves[(s+7)*4+3]))/128))
 const reliefDepth=dev.createBuffer({size:96*80*8,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST})
 const reliefField=dev.createBuffer({size:96*80*4,usage:GPUBufferUsage.STORAGE})
 const applyFold=(pass,binding,buffer)=>dev.createBindGroup({layout:pass.getBindGroupLayout(0),
   entries:[{binding:0,resource:{buffer:ubo}},...pattern,{binding:11,resource:{buffer:cloth}},{binding,resource:{buffer}}]})
 const foldInput=applyFold(sampleFold,28,reliefDepth)
 const foldSolve=group(shapeFold,[[28,reliefDepth],[29,reliefField]])
 const foldOutput=applyFold(fitFold,29,reliefField)
 const welts=stitches.map(list=>{
   const info=upload(list,GPUBufferUsage.STORAGE)
   const frames=dev.createBuffer({size:list.byteLength*3,usage:GPUBufferUsage.STORAGE})
   const map=[[0,ubo],[11,cloth],[19,info],[20,frames]]
   return {count:Math.ceil(list.length/256),read:group(framePipe,map),write:group(seamPipe,map)}
 })
 const preBind=group(prime,[[0,ubo],[12,cloth]])
 let skinEnd=0
 while(skinEnd<common.i&&idx[skinEnd]<common.skin)skinEnd+=3
 const supportBind=group(contactPipe,[[0,ubo],[12,cloth]])
 function garmentElements(from,to,view){
   const items=new Uint32Array(to.i-from.i)
   let n=0
   for(let j=from.i;j<to.i;j+=3){
     const k=16*idx[j],b=verts[k+7],y=verts[k+1]
     const upper=b===3||b===25,lower=b===4||b===26
     if(view===1){
       if(!(b===25&&y<135))continue
     }else if(view===2){
       if(!(upper||(lower&&y>=96)))continue
     }else if(!(b<=1||b===21||b===43||(upper&&y>=133.27)||((b===50||b===51)&&y>93)))continue
     for(let i=0;i<3;i++)items[n++]=idx[j+i]-from.v
   }
   return {buffer:upload(items.subarray(0,n),GPUBufferUsage.INDEX),count:n}
 }
 const faceBind=dev.createBindGroup({layout:facePipe.getBindGroupLayout(0),entries:[
   {binding:0,resource:{buffer:ubo}},...pattern,{binding:12,resource:{buffer:cloth}}
 ]})
 function faceElements(){
   const elements=new Uint32Array(common.i)
   let n=0
   for(let i=0;i<common.i;i+=3){
     const k=16*idx[i],material=verts[k+3]
     if(material!==1&&material!==11)continue
     if(verts[k+2]<-3.26||verts[k+1]>169.52||verts[k+1]<145.26)continue
     elements[n++]=idx[i];elements[n++]=idx[i+1];elements[n++]=idx[i+2]
   }
   return {indices:upload(elements.subarray(0,n),GPUBufferUsage.INDEX),count:n}
 }
 const cheek=faceElements()
 const surfaceIndices=[[polar,dial],[common,polar]].map(([from,to])=>[0,1,2].map(i=>garmentElements(from,to,i)))
 function findSurface(encoder,eva){
   const pass=encoder.beginRenderPass({colorAttachments:[{view:heights,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}]})
   pass.setPipeline(contactPipe);pass.setBindGroup(0,supportBind)
   const group=surfaceIndices[+eva]
   for(let i=0;i<group.length;i++){
     const {buffer,count}=group[i]
     pass.setIndexBuffer(buffer,'uint32');pass.drawIndexed(count,1,0,0,i)
   }
   pass.end()
   const skin=encoder.beginRenderPass({colorAttachments:[{view:rawFace,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}]})
   skin.setPipeline(facePipe);skin.setBindGroup(0,faceBind)
   skin.setIndexBuffer(cheek.indices,'uint32')
   skin.drawIndexed(cheek.count)
   skin.end()
   const sweep=encoder.beginComputePass()
   for(const [pipe,group] of march){
     sweep.setPipeline(pipe);sweep.setBindGroup(0,group)
     sweep.dispatchWorkgroups(fieldSize[0]/8,fieldSize[1]/8)
   }
   for(const [pipe,group] of contour){
     sweep.setPipeline(pipe);sweep.setBindGroup(0,group)
     sweep.dispatchWorkgroups(faceSize[0]/8,faceSize[1]/8)
   }
   sweep.end()
 }
 // Only the two eye sockets need this resolution. The same triangles
 // which form the moving lid rims, nose and brow block the iris light.
 const apertureIndices=[]
 for(let k=0;k<skinEnd;k+=3){
   const p=16*idx[k]
   if(verts[p+3]!==1||verts[p+1]<157.5||verts[p+1]>166.8||verts[p+2]<3.35)continue
   apertureIndices.push(idx[k],idx[k+1],idx[k+2])
 }
 const lids=upload(new Uint32Array(apertureIndices),GPUBufferUsage.INDEX)
 const eyeSamples=512
 const lidDepth=dev.createTexture({size:[2*eyeSamples,eyeSamples],format:'depth32float',
   usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT}).createView()
 const lidBind=dev.createBindGroup({layout:lidPipe.getBindGroupLayout(0),entries:[
   {binding:0,resource:{buffer:ubo}},{binding:12,resource:{buffer:cloth}}]})
 function shadeOrbits(encoder){
   const pass=encoder.beginRenderPass({colorAttachments:[],depthStencilAttachment:{
     view:lidDepth,depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'}})
   pass.setPipeline(lidPipe);pass.setBindGroup(0,lidBind)
   pass.setVertexBuffer(0,vbo);pass.setIndexBuffer(lids,'uint32')
   for(let i=0;i<2;i++){
     pass.setViewport(i*eyeSamples,0,eyeSamples,eyeSamples,0,1)
     pass.drawIndexed(apertureIndices.length,1,0,0,i)
   }
   pass.end()
 }
 const details=[]
 for(const section of bristles){
   section.offset=details.length/4
   const {v,count,steps,sides}=section
   for(let j=0;j<count;j++)details.push(v+j*(steps+1)*(sides+1),sides,steps,j)
 }
 const follicles=upload(new Uint32Array(details),GPUBufferUsage.VERTEX)
 // Polar iris geometry is sampled in material space. Growing it once on
 // the GPU keeps the two eyes independent and all levels in register.
 // The 4K macro recording can spend an extra 240 MiB on the polar
 // fields. Ordinary playback keeps the smaller working set.
 const irisSize=ultra?[8192,1280,2]:[4096,640,2],irisLevels=ultra?8:7
 const irisMaps=['rgba16float','rgba8unorm'].map(format=>dev.createTexture({
   size:irisSize,format,mipLevelCount:irisLevels,
   usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING
 }))
 {
   const make=dev.createCommandEncoder()
   const view=(i,level)=>irisMaps[i].createView({baseMipLevel:level,mipLevelCount:1,dimension:'2d-array'})
   for(let level=0;level<irisLevels;level++){
     const pass=make.beginComputePass()
     const kernel=level?downsampleIris:growIris
     const entries=[{binding:47,resource:view(0,level)},{binding:48,resource:view(1,level)}]
     if(level)entries.push({binding:45,resource:view(0,level-1)},{binding:46,resource:view(1,level-1)})
     pass.setPipeline(kernel)
     pass.setBindGroup(0,dev.createBindGroup({layout:kernel.getBindGroupLayout(0),entries}))
     pass.dispatchWorkgroups(Math.ceil((irisSize[0]>>level)/8),Math.ceil((irisSize[1]>>level)/8),2)
     pass.end()
   }
   dev.queue.submit([make.finish()])
 }
 const irides=irisMaps.map((m,i)=>({binding:45+i,resource:m.createView({dimension:'2d-array'})}))
 const lensDetail=dev.createTexture({size:[2048,1024],format:'rgba8unorm',
   usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}).createView()
 const lensBind=dev.createBindGroup({layout:lensPipe.getBindGroupLayout(0),entries:[
   {binding:0,resource:{buffer:ubo}},...pattern,{binding:12,resource:{buffer:cloth}}
 ]})
 // The mirror views the same lashes as the camera. The two halves of
 // the atlas belong to the two eyes. A second chart uses scan space.
 function reflectLashes(encoder){
   const pass=encoder.beginRenderPass({colorAttachments:[{view:lensDetail,
     clearValue:[1,1,1,1],loadOp:'clear',storeOp:'store'}]})
   pass.setPipeline(lensPipe);pass.setBindGroup(0,lensBind)
   pass.setVertexBuffer(0,follicles);pass.setIndexBuffer(strip,'uint32')
   const {offset,steps,count}=bristles[0]
   pass.drawIndexed(6,count,0,0,offset)
   pass.drawIndexed(6*steps,count,12,0,offset)
   pass.drawIndexed(6*steps,count,0,2*(steps+3),offset)
   pass.end()
 }
 const detailBind=dev.createBindGroup({layout:detailPipe.getBindGroupLayout(0),entries:[
   {binding:0,resource:{buffer:ubo}},...pattern,{binding:12,resource:{buffer:cloth}}
 ]})
 const castBind=dev.createBindGroup({layout:shadow.getBindGroupLayout(0),entries:[
   {binding:0,resource:{buffer:ubo}},...pattern,{binding:12,resource:{buffer:cloth}}
 ]})
 // The reflection fades out below the knee. Discard whole triangles
 // above the corresponding rest-space band once, when uploading.
 const below=(start,end)=>{
   const compact=new Uint32Array(end-start)
   let n=0
   for(let i=start;i<end;i+=3){
     const k=16*idx[i]
     if(verts[k+7]<50||verts[k+1]>76)continue
     compact[n++]=idx[i];compact[n++]=idx[i+1];compact[n++]=idx[i+2]
   }
   return {buffer:upload(compact.subarray(0,n),GPUBufferUsage.INDEX),count:n}
 }
 const reflectionIndices=[below(polar.i,dial.i),below(common.i,polar.i)]
 const mirrorData=new Float32Array(uniforms.length)
 const mirrorScene=dev.createBuffer({size:mirrorData.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
 // The local light field includes the opposite side of the model
 // and surfaces hidden from the camera. Each sample records the
 // moving vertex index, rather than a copy of a resting coordinate.
 const grid=[96,192,96],levels=6
 const field=dev.createTexture({dimension:'3d',size:grid,mipLevelCount:levels,format:'rgba8unorm',
    usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING})
 const level=i=>field.createView({dimension:'3d',baseMipLevel:i,mipLevelCount:1})
 const renderField=[
   {binding:32,resource:field.createView()},
   {binding:35,resource:dev.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'})}]
 const cells=dev.createBuffer({size:grid[0]*grid[1]*grid[2]*4,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST})
 const combBind=dev.createBindGroup({layout:combLight.getBindGroupLayout(0),entries:[
   {binding:0,resource:{buffer:ubo}},{binding:6,resource:{buffer:guideBuffer}},
   ...renderField,{binding:38,resource:capVisibility},{binding:39,resource:capEnergy},{binding:36,resource:{buffer:localLight}}]})
 const fieldData={binding:31,resource:{buffer:cells}}
 const seedMap=(a,b)=>{
   const ids=[]
   for(let i=0;i<common.v;i+=7){
     const mat=verts[i*16+3]
     if(mat===1||mat===2||mat===11)ids.push(i)
   }
   for(let i=a.v;i<b.v;i++){
     const j=i*16,m=verts[j+3],k=verts[j+7]
     // Resolve every few millimetres across the shell. The tiny
     // decorative fixtures already lie over filled cells.
     if(m===19||m===27||k===47)continue
     if((i&3)===0||m===16&&verts[j+15]===-1&&(i&1)===0)ids.push(i)
   }
   const list=upload(new Uint32Array(ids),GPUBufferUsage.STORAGE)
   const entries=[{binding:0,resource:{buffer:ubo}},{binding:4,resource:shadowTex},
     ...fibreShadow,...pattern,{binding:6,resource:{buffer:guideBuffer}},
     {binding:10,resource:{buffer:neighbors}},{binding:12,resource:{buffer:cloth}},fieldData,{binding:34,resource:{buffer:list}}]
   return {bind:dev.createBindGroup({layout:depositLight.getBindGroupLayout(0),entries}),n:ids.length}
 }
 const depositTables=[seedMap(polar,dial),seedMap(common,polar)]
 const receiveField=dev.createBindGroup({layout:receiveLight.getBindGroupLayout(0),
   entries:[fieldData,{binding:33,resource:level(0)}]})
 const filters=Array.from({length:levels-1},(_,i)=>dev.createBindGroup({layout:diffuseLight.getBindGroupLayout(0),
   entries:[{binding:32,resource:level(i)},{binding:33,resource:level(i+1)}]}))
 function lightField(encoder,eva,crop){
   const {bind,n}=depositTables[+eva]
   encoder.clearBuffer(cells)
   const pass=encoder.beginComputePass()
   pass.setPipeline(depositLight);pass.setBindGroup(0,bind)
   pass.dispatchWorkgroups(Math.ceil((n+(crop?0:4*GUIDES*NODES))/128))
   pass.setPipeline(receiveLight);pass.setBindGroup(0,receiveField)
   pass.dispatchWorkgroups(grid[0]/8,grid[1]/4,grid[2]/4)
   pass.setPipeline(diffuseLight)
   for(let i=0;i<filters.length;i++){
     pass.setBindGroup(0,filters[i])
     const d=8<<i
     pass.dispatchWorkgroups(Math.ceil(grid[0]/d),Math.ceil(grid[1]/d),Math.ceil(grid[2]/d))
   }
   pass.setPipeline(combLight);pass.setBindGroup(0,combBind)
   pass.dispatchWorkgroups(Math.ceil((GUIDES*NODES+capGrid[0]*capGrid[1]*capGrid[2])/64))
   pass.end()
 }
 const surfaceBind=(pipeline,buffer)=>dev.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
   ...[{buffer},portrait,atlasView,dev.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear',maxAnisotropy:4}),shadowTex,dev.createSampler({compare:'less-equal',minFilter:'linear',magFilter:'linear'})].map((resource,binding)=>({binding,resource})),
   ...renderField,...fibreShadow,...pattern,...district,...irides,{binding:49,resource:lidDepth},{binding:44,resource:lensDetail},{binding:10,resource:{buffer:neighbors}},{binding:12,resource:{buffer:cloth}}
 ]})
 const mainBind=surfaceBind(pipe,ubo),mirrorBind=surfaceBind(mirrorPipe,mirrorScene)
 const dressBind=surfaceBind(dress,ubo)
 // Read only the latest completed control chart. No pointer handler
 // waits on the GPU. If both slots are busy, leave this frame alone.
 const controlBytes=512*512*4
 const controlBuffer=dev.createBuffer({size:controlBytes,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC})
 const slots=Array.from({length:2},()=>({busy:false,
   staging:dev.createBuffer({size:controlBytes,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST}),
   array:new Uint32Array(controlBytes/4)}))
 let handles,readBind,frameNumber=0,lastRead=-Infinity
 function chart(encoder,touch,view){
   const now=performance.now()
   if(!touch?.surface||!touch.enabled||now-lastRead<22)return
   const slot=slots.find(s=>!s.busy)
   if(!slot)return
   const {staging,array}=slot
   slot.busy=true;lastRead=now
   const step=Math.ceil(Math.max(w,h)/512),width=Math.ceil(w/step),height=Math.ceil(h/step)
   const length=4*width*height
   const resolve=encoder.beginComputePass()
   resolve.setPipeline(readPipe);resolve.setBindGroup(0,readBind)
   resolve.dispatchWorkgroups(Math.ceil(width/8),Math.ceil(height/8));resolve.end()
   encoder.copyBufferToBuffer(controlBuffer,0,staging,0,length)
   const snapshot={...view,frame:frameNumber,width,height,step,w,h,array}
   return async()=>{
     try{
       await staging.mapAsync(GPUMapMode.READ,0,length)
       array.set(new Uint32Array(staging.getMappedRange(0,length)))
       staging.unmap()
       touch.surface(snapshot)
     }catch(e){
       if(!document.hidden)console.warn("Picking by geometry",e)
     }finally{slot.busy=false}
   }
 }
 let mirror,underStage,skyBind
 const subframes=dev.createBuffer({size:8*144,usage:GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST})
 let negative,filmBind,developBind
 let color,depth,resolved,postBind,localShade,shadeBind,w=0,h=0
 // Keep the studio rods and pupil integrator intact when a screening
 // borrows the canvas. Allocate its swept groom only on first playback.
 let filmHair,previewHair
 // Reconstruct a paused link using the same rods as live playback. A
 // spare groom lets the visitor orbit/relight during a long backward
 // seek. Only swap once a complete pose is ready, including its inertia.
 draw.rehearse=state=>{
   if(!state){
     const resident=filmHair
     filmHair=previewHair;previewHair=resident
     return
   }
   const {time,mode,expression,eva,presence,walk}=state
   const {bones}=rig(time,mode,null,expression,eva,presence,walk)
   previewHair??=createHair(true,forehead,cranialField)
   previewHair.advance(bones,state.dt,state,eva?evaDrape:drape)
 }
 const pupils=[.33,.33]
 // Explore takes ownership of the live rods, including their velocities.
 // Ordinary exits never disturb the studio simulation.
 draw.takeOver=()=>{
   if(filmHair){
     const old=grooms[0]
     grooms[0]=filmHair;filmHair=old
     pupils[0]=pupils[1]
   }
 }
 return draw
 function draw(state){
 frameNumber++
 const eva=!!state.eva,track=+!!state.screening
 const hair=track?(filmHair??=createHair(true,forehead,cranialField)):grooms[+!!state.loose]
 const crop=!!state.crop
 if(w!=canvas.width||h!=canvas.height){
 w=canvas.width;h=canvas.height;color?.destroy();depth?.destroy()
 negative?.destroy();negative=null;developBind=null
 mirror?.destroy();underStage?.destroy()
 const spec={size:[Math.ceil(w*.5),Math.ceil(h*.5)],format:'rgba16float',
   usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}
 mirror=dev.createTexture(spec)
 underStage=dev.createTexture({...spec,format:'depth32float',usage:GPUTextureUsage.RENDER_ATTACHMENT})
 skyBind=makeSky(mirror.createView())
 let settings={size:[w,h],sampleCount:4,usage:GPUTextureUsage.RENDER_ATTACHMENT}
 color=dev.createTexture({...settings,format})
 settings.usage|=GPUTextureUsage.TEXTURE_BINDING
 depth=dev.createTexture({...settings,format:'depth32float'})
 handles?.destroy()
 handles=dev.createTexture({...settings,...idTarget})
 readBind=dev.createBindGroup({layout:readPipe.getBindGroupLayout(0),entries:[
   {binding:0,resource:{buffer:ubo}},{binding:8,resource:depth.createView()},
   {binding:26,resource:handles.createView()},{binding:27,resource:{buffer:controlBuffer}}
 ]})
 resolved?.destroy()
 resolved=dev.createTexture({...settings,sampleCount:1,format})
 localShade?.destroy()
 localShade=dev.createTexture({...settings,sampleCount:1,format:'rg16float'})
 shadeBind=dev.createBindGroup({layout:shadePipe.getBindGroupLayout(0),entries:[
  {binding:0,resource:{buffer:ubo}},{binding:8,resource:depth.createView()}
 ]})
 const makeGrade=target=>dev.createBindGroup({layout:target.getBindGroupLayout(0),entries:[
  {binding:0,resource:{buffer:ubo}},
  {binding:3,resource:dev.createSampler({magFilter:'linear',minFilter:'linear'})},
  {binding:7,resource:resolved.createView()},{binding:8,resource:depth.createView()},{binding:13,resource:localShade.createView()}
 ]})
 postBind=makeGrade(postPipe);filmBind=makeGrade(exposeFilm)
 }
 let {angle,pitch,at,dist,light,exposure,cool,mode,time,material,fov}=state
 if(state.neutral){time=0;mode=7}
 let {bones,sole,breathing,pose,brow,k,focus,body,eye:irisTarget,features,act,attention,lidRest,fixation,gaitSpeed,padContacts,wink=0}=rig(time,mode,state.touch,state.expression,eva,state.presence,state.walk)
 if(attention)aimIdle(state.presence,attention,bones,pose)
 const faceCamera=state.follow==='mouth'||state.follow==='pair'||(mode===4&&state.follow===1)
 const instrument=state.follow==='dial'
 if(state.follow==='ear'||faceCamera){
   // Mouth studies use the lip anchor in bind coordinates. Move the
   // camera with the same vertical adjustment as the centre of the lips.
   const localY=at[1]-shankRise+(state.follow==='mouth'?.606:0)
   at=at.map((v,i)=>bones[44+i]+bones[32+i]*at[0]+bones[36+i]*localY+bones[40+i]*at[2])
 }
 else if(instrument){
   const p=eva?[25.299,97.445,3.382]:[24.594,94.95,3.503]
   const base=16*26
   at=p.map((_,i)=>bones[base+12+i]+bones[base+i]*p[0]+bones[base+4+i]*p[1]+bones[base+8+i]*p[2])
 }
 else if(state.follow===4){
   let tracking=Math.max(0,Math.min(1,(38-dist)/18))
   const delta=at.map((v,i)=>v-[3.01,160.91+shankRise,7.76][i])
   at=at.map((v,i)=>v+tracking*(irisTarget[i]+bones[32+i]*delta[0]+bones[36+i]*delta[1]+bones[40+i]*delta[2]-v))
 }
 else if(state.follow==='joint'){
   const aim=jointFrame(bones,body,state.jointKey,0,state.handBack,state.handPinch,state.handFocus).at
   state.jointAim=at=at.map((v,i)=>v+aim[i]-state.jointBase[i])
 }
 else if(mode==4&&state.follow!=null){
 let pivot=state.follow<2?focus:body,offset=state.follow<2?[0,160.49+shankRise,5.48]:[0,126+shankRise,0]
 let follow=state.follow==3?0:Math.min(1,Math.max(0,(320-dist)/100))
 at=at.map((v,i)=>v+follow*(pivot[i]-offset[i]))
 }
 const film=state.film??1
 const phase=mode===5?time:(state.clock??time)
 if(act&&(state.dolly??state.directed)){
   const weight=state.dolly??1
   const dolly=act.drift
   angle+=weight*(dolly*.21+.031*Math.sin(time*.785398))
   pitch+=weight*.027*Math.sin(time*.392699)
   dist*=1.-weight*.154*dolly
   at=plus(at,[weight*.36*Math.sin(time*.785398),weight*.81*dolly,0])
   state.actual={angle,pitch,dist,at}
 }
 // Translate the camera and target together along the horizontal
  // film axis. Keep a little sway and leave room for the right rail.
  // Picking, depth of field, lighting and print use this same camera.
  state.framed=false
  if(state.trackFace){
    // The comparison lens sits just below the point between the eyes.
    // Translate the whole camera rather than steering it through a nod.
    // Save the world position for a seamless handoff to manual orbit.
    const neutral=[0,160.5+shankRise,5]
    at=at.map((v,i)=>v+focus[i]-neutral[i])
    state.actual={angle,pitch,dist,at}
    state.framed=true
  }
  if(state.frameHead>0){
    const c=Math.cos(angle),sn=Math.sin(angle)
    const lean=(focus[0]-at[0])*c-(focus[2]-at[2])*sn
    const width=2*dist*Math.tan(.5*fov)*w/h
    const offset=state.frameHead*(lean*.83+Math.min(1.32,width*.04))
    at=plus(at,[offset*c,0,-offset*sn])
    state.actual={angle,pitch,dist,at}
    state.framed=true
  }
  let direction=[Math.sin(angle)*Math.cos(pitch),Math.sin(pitch),Math.cos(angle)*Math.cos(pitch)]
 if(instrument){
   const v=direction,j=26*16
   direction=unit(v.map((_,i)=>bones[j+i]*v[0]+bones[j+4+i]*v[1]+bones[j+8+i]*v[2]))
 }
 if(state.follow===4||faceCamera){
   const local=direction
   const tracking=faceCamera?1:Math.max(0,Math.min(1,(38-dist)/18))
   direction=unit(local.map((v,i)=>v*(1-tracking)+tracking*(bones[32+i]*local[0]+bones[36+i]*local[1]+bones[40+i]*local[2])))
 }
 let eye=plus(at,scale(direction,dist))
 // Recognition in Contact has an object of attention. The eyes find
 // it during a saccade and counter-rotate as the head nods. Leave the
 // authored glance alone in profile, outside the comfortable gaze cone.
 if(act&&act.attend>0){
   const h=bones
   const to=eye.map((n,i)=>n-irisTarget[i]+3.01*h[32+i]+1.091*h[40+i]-.122*h[36+i])
   const proj=i=>h[i]*to[0]+h[i+1]*to[1]+h[i+2]*to[2]
   const depth=proj(40)
   if(depth>13){
     const az=proj(32)/depth,el=proj(36)/depth
     const unit=Math.max(0,Math.min(1,(.586-Math.hypot(az,1.12*el))/.331))
     const catchUp=act.attend*unit*unit*(3-2*unit)
     const fix=(i,v,offset,control)=>{
       pose[i]+=catchUp*(v+offset-control)
     }
     fix(1,16.3*Math.tanh(az*3.784),.271*Math.sin(5.2*time),act.gazeX)
     fix(2,-11.27*Math.tanh(el*5.17),1.44+.191*Math.sin(7.3*time),act.gazeY)
   }
 }
 const beacon=act?.pulse??(.19+.085*Math.sin(time*1.5708))
 let sun=unit([Math.sin(light),.65-.164*film,Math.cos(light)]),span=Math.min(117,Math.max(33,dist*.34))

 // Keep a close study level in head space. The light stays in the room.
 const viewUp=faceCamera?bones.slice(36,39):instrument?bones.slice(26*16+4,26*16+7):undefined
 data.set(camera(eye,at,w/h,fov,0,viewUp),0);data.set(camera(plus(at,scale(sun,175)),at,1,1,span),16)
 // Opening a drawer shifts the film gate without changing the lens or
  // the physical position of a light. Export uses the unobstructed gate.
  const dx=state.drawerX||0,dy=(state.gate||0)+(state.drawerY||0)
  if(dx||dy)for(let j=0;j<16;j+=4){
    data[j]+=dx*data[j+3]
    data[j+1]+=dy*data[j+3]
  }
 // A studio portrait starts after the performer has adapted to the key.
  // Subsequent light changes retain the animated pupil response.
  const pupilTarget=.501-.168*Math.min(1.32,exposure*(.52+.61*Math.max(.0,Math.cos(light))))-.119*beacon*film
  const pupil=pupils[track]=state.startAdapted?pupilTarget:pupils[track]+(pupilTarget-pupils[track])*(1-Math.exp(-4*(state.dt??1/60)))
 if(state.lid>0)pose[0]=Math.max(pose[0],state.lid)
 data.set([...eye,1,...sun,(crop?-2:2)*span/mapRes,state.fixedPupil??pupil,Math.max(-wink,state.touch?.blink?.[0]||0),Math.max(wink,state.touch?.blink?.[1]||0),+!state.loose,...pose,cool,exposure,mode==4?0:Math.max(0,1-Math.abs(at[1]-87-shankRise*.5)/32),brow,w,h,material,k,...bones],32)
 const focusPoint=state.follow===4?irisTarget:state.follow==='joint'||faceCamera||dist<42||at[1]<141?at:plus(focus,scale(bones.slice(40,43),2.56))
 const focal=direction[0]*(eye[0]-focusPoint[0])+direction[1]*(eye[1]-focusPoint[1])+direction[2]*(eye[2]-focusPoint[2])
 // The glass only affects the primary camera in the eye inspector.
 const glass=state.follow===4?Math.max(0,dist-1.06)*Math.max(0,Math.min(1,(22-dist)*.16667)):0
 data.set([...features,film,phase,beacon,angle,glass,dist,focal,state.aperture??.74,...direction,mode===4?0:Math.tan(fov/2)*2],56+64*16)
 const begin=eva?common.v:polar.v,end=eva?polar.v:dial.v
 data.set(sole,data.length-8-6*4)
 data.set([begin,end,+eva,state.glare??0],data.length-4-6*4)
 data.set(soft(bones,mode,time,eva,breathing,state.dt??1/60,state.touch?.value,state.presence,state.walk),data.length-6*4)
 jointPalette(data,bones)
 // Cull the mirrored half-space at portrait distance. Test the
 // bottom of the projected frustum against the bounds of a long stride.
 const edge=data[13]+data[15]+48*Math.abs(data[1]+data[3])+72*Math.abs(data[9]+data[11])
 const seeFloor=mode!==4&&!material&&edge>0&&eye[1]>.01
 data[50]=+seeFloor
 uniforms[data.length+3]=state.originalProfile?0:1
 uniforms[data.length+11]=state.lipGuide?1:0
 uniforms.set(lidRest,frameFloats+lipTable+eyeTable)
 uniforms.set(fixation,frameFloats+lipTable+eyeTable+2)
 // In the continuous film the travelling camera arrives at the mark
 // at the end of the take. The loop in the viewer uses a moving deck.
 const followWalk=film>0&&state.crossing!=null
 uniforms.set([followWalk?gaitSpeed*(time-state.crossing):0,
    gaitSpeed*time,followWalk?0:gaitSpeed*2/3,0],frameFloats+lipTable+eyeTable+4)
 if(padContacts)uniforms.set(padContacts,contactOffset)
 else uniforms.fill(0,contactOffset)
 dev.queue.writeBuffer(ubo,0,uniforms)
 if(seeFloor){
   mirrorData.set(uniforms)
   for(let i=4;i<8;i++)mirrorData[i]*=-1
   mirrorData[33]=-eye[1];mirrorData[35]=-1
   mirrorData[52]=mirror.width;mirrorData[53]=mirror.height
   dev.queue.writeBuffer(mirrorScene,0,mirrorData)
 }
 // Pinned roots are stored separately. No invisible lengths need a
 // simulation while the chignon is worn. Releasing it reseeds the rods.
 if(!crop){
   hair.advance(bones,state.dt??1/60,state,eva?evaDrape:drape)
   dev.queue.writeBuffer(guideBuffer,0,hair.buffer)
 }else state.reseed=false
 state.inPlace=!crop&&hair.tuck
 if(state.touch)state.touch.observe({frame:frameNumber,mode,time,eva,crop,bones,eye,at,viewUp,gate:dy,shiftX:dx,fov,vp:data.subarray(0,16),hair,pose,k})
 const encoder=dev.createCommandEncoder()
 if(showOriginal!==!!state.originalProfile){
   showOriginal=!!state.originalProfile
   const base=showOriginal?0:4*profileSize
   for(const c of copies)encoder.copyBufferToBuffer(profiles,base+c.offset,vbo,c.vertex,c.length)
 }
 // Only a knee brought close to the ribs can press the two layers
 // together. Check both thighs even when the user is posing by hand.
 const foldAngle=i=>bones[20]*bones[i+4]+bones[21]*bones[i+5]+bones[22]*bones[i+6]
 const closeFold=Math.min(foldAngle(50*16),foldAngle(51*16))<-.784
 if(closeFold)encoder.clearBuffer(reliefDepth)
 const skin=encoder.beginComputePass()
 skin.setPipeline(solveFace);skin.setBindGroup(0,expressionGroup)
 skin.dispatchWorkgroups(Math.ceil(common.skin/128))
 skin.setPipeline(skinPipe);skin.setBindGroup(0,skinGroup)
 skin.dispatchWorkgroups(Math.ceil((end-begin)/128))
 // Read the posed side panels after skinning. Only the inner
 // sleeve chart is written, before any seam normals are evaluated.
 skin.setPipeline(joinPipe);skin.setBindGroup(0,join)
 skin.dispatchWorkgroups(sleeveGroups[+eva],2)
 if(closeFold){
   skin.setPipeline(sampleFold);skin.setBindGroup(0,foldInput)
   skin.dispatchWorkgroups(Math.ceil((end-begin)/128))
   skin.setPipeline(shapeFold);skin.setBindGroup(0,foldSolve)
   skin.dispatchWorkgroups(12,10)
   skin.setPipeline(fitFold);skin.setBindGroup(0,foldOutput)
   skin.dispatchWorkgroups(Math.ceil((end-begin)/128))
 }
 const seams=welts[+eva]
 skin.setPipeline(framePipe);skin.setBindGroup(0,seams.read)
 skin.dispatchWorkgroups(seams.count)
 skin.setPipeline(seamPipe);skin.setBindGroup(0,seams.write)
 skin.dispatchWorkgroups(seams.count)
 skin.end()
 if(!crop)findSurface(encoder,eva)
 const shortSteps=Math.fround(dist)<36&&glass<=0?2*rootSteps:rootSteps
 if(lastSuit!==eva||lastCrop!==crop||lastSteps!==shortSteps){
   lastSuit=eva;lastCrop=crop;lastSteps=shortSteps;countMesh(eva,crop,shortSteps)
 }
 const clipped=!crop&&Math.fround(dist)<24
 if(clipped)cameraFibres(encoder)
 const indexEnd=crop?indexCount:pinned.i
 function render(p,b,d,c){
 let pass=encoder.beginRenderPass({colorAttachments:c?[{view:color.createView(),resolveTarget:resolved.createView(),loadOp:'clear',storeOp:'discard'},
 {view:handles.createView(),clearValue:[0,0,0,0],loadOp:'clear',storeOp:'store'}]:[],depthStencilAttachment:{view:d,depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'}})
 if(c){
   pass.setPipeline(prime);pass.setBindGroup(0,preBind);pass.setIndexBuffer(ibo,'uint32')
   pass.drawIndexed(skinEnd)
   pass.drawIndexed(eva?polar.i-common.i:dial.i-polar.i,1,eva?common.i:polar.i)
 }
 // Resolve solid centres before expensive skin shading. Only the
 // thin translucent edge belongs in the final compositing pass.
 const drawFibres=()=>{
   if(clipped)pass.drawIndexedIndirect(seen,0)
   else if(!crop)pass.drawIndexed(edges.length,strands)
   if(crop){
     for(let [start,count] of batch)pass.drawIndexed(shortSteps*6,count,0,0,strands+start)
   }else pass.drawIndexed(shortSteps*6,pinned.roots,0,0,clipped?strands*pieces:strands)
 }
 if(c){
   pass.setIndexBuffer(strip,'uint32')
   pass.setPipeline(hairPipe);pass.setBindGroup(0,hairBind)
   drawFibres()
 }
 if(c){pass.setPipeline(studio);pass.setBindGroup(0,skyBind);pass.draw(3)}
 pass.setPipeline(p);pass.setBindGroup(0,b);pass.setVertexBuffer(0,vbo);pass.setIndexBuffer(ibo,'uint32')
 const firstEnd=(!c&&eva)?polar.i:common.i,second=c?dial.i:(eva?dial.i:polar.i)
 const filterHairs=c&&!material
 let first=0
 if(filterHairs){
    // Draw the exposed eye between lashes and brows first. Its wet
    // surface occludes the much more expensive underlying skin.
    // Keep the identical depth and UV tests in profile and blinks.
    const [lashes,brows]=bristles
    pass.drawIndexed(brows.i-lashes.end,1,lashes.end)
    pass.drawIndexed(lashes.i)
    first=brows.end
 }
 if(crop){
   pass.drawIndexed(cap.i-first,1,first)
   pass.drawIndexed(firstEnd-cap.end,1,cap.end)
 }else pass.drawIndexed(firstEnd-first,1,first)
 if(c){
   pass.setPipeline(dress);pass.setBindGroup(0,dressBind)
   pass.drawIndexed(eva?polar.i-common.i:dial.i-polar.i,1,eva?common.i:polar.i)
   pass.setPipeline(p);pass.setBindGroup(0,b)
 }
 pass.drawIndexed(indexEnd-second,1,second)
 if(c){
   pass.setIndexBuffer(strip,'uint32')
   if(!material){
     pass.setPipeline(detailPipe);pass.setBindGroup(0,detailBind)
     pass.setVertexBuffer(0,follicles)
     for(const section of bristles)pass.drawIndexed(6*section.steps,section.count,0,0,section.offset)
     pass.setPipeline(feather);pass.setBindGroup(0,featherBind)
     drawFibres()
   }
 }
 pass.end()
 }
 function lightHair(){
   const draw=(options,pipeline,bindings)=>{
     const pass=encoder.beginRenderPass(options)
     pass.setPipeline(pipeline);pass.setBindGroup(0,bindings)
     pass.setIndexBuffer(strip,'uint32')
     if(crop){
       // The pinned style uses only the hairline, sideburns and chignon.
       // Resolve these into their own four-layer light field every frame.
       for(const [start,count] of batch){
         const a=Math.ceil(start/4),b=Math.floor((start+count)/4)
         if(b>a)pass.drawIndexed(rootSteps*6,b-a,0,0,strands/4+a)
       }
     }else{
       pass.drawIndexed(edges.length,strands/4)
       pass.drawIndexed(rootSteps*6,Math.floor(pinned.roots/4),0,0,strands/4)
     }
     pass.end()
   }
   draw({colorAttachments:[],depthStencilAttachment:{view:fibreStart,
     depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'}},hairShadow,hairLight)
   // Destination transmission is multiplied by 1 - opacity for each
   // layer. This product is independent of the order of the fibres.
   draw({colorAttachments:[{view:fibreLight,clearValue:[1,1,1,1],
     loadOp:'clear',storeOp:'store'}]},attenuate,attenuation)
 }
 lightHair()
 render(shadow,castBind,shadowTex,false)
 if(!material)lightField(encoder,eva,crop)
 if(!material){shadeOrbits(encoder);reflectLashes(encoder)}
 if(seeFloor){
   const pass=encoder.beginRenderPass({colorAttachments:[{view:mirror.createView(),clearValue:[0,0,0,0],loadOp:'clear',storeOp:'store'}],
     depthStencilAttachment:{view:underStage.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'discard'}})
   const {buffer,count}=reflectionIndices[+eva]
   pass.setPipeline(mirrorPipe);pass.setBindGroup(0,mirrorBind)
   pass.setVertexBuffer(0,vbo);pass.setIndexBuffer(buffer,'uint32')
   pass.drawIndexed(count);pass.end()
 }
 // The still camera shares geometry, motion and shadows across
 // subpixel exposures. Rotate the lens pattern between samples.
 const takes=state.samples??(state.print?8:1)
 const patternXY=takes>=8?[[1,5],[3,-1],[-5,3],[-3,-7],[-1,-3],[7,1],[-7,-5],[5,7]]:
   takes>=4?[[-2,-6],[2,6],[-6,2],[6,-2]]:takes>=2?[[-4,4],[4,-4]]:null
 // A print keeps one instant. A time exposure can spread the same
 // eight locations over two or four rig samples within a video frame.
 const slice=state.shutterIndex??0,shutter=state.shutterCount??1
 const offsets=shutter===1?patternXY:shutter>takes?[patternXY[slice%takes]]:
   patternXY.filter((_,i)=>i%shutter===slice)
 const final=context.getCurrentTexture().createView()
 if(offsets){
   if(!negative){
     negative=dev.createTexture({format:'rgba16float',size:[w,h],
       usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING})
     developBind=dev.createBindGroup({layout:resolveFilm.getBindGroupLayout(0),
       entries:[{binding:30,resource:negative.createView()}]})
   }
   // eye.w remains positive in the primary view. The integer part
   // indexes the lens pattern without advancing the scene clock.
   const samples=new Float32Array(offsets.length*36)
   offsets.forEach(([x,y],index)=>{
     const sub=samples.subarray(36*index)
     sub.set(data.subarray(0,36))
     for(let j=0;j<16;j+=4){
       sub[j]+=data[j+3]*x/(8*w)
       sub[j+1]+=data[j+3]*y/(8*h)
     }
     sub[35]=index*shutter+slice+1
   })
   dev.queue.writeBuffer(subframes,0,samples)
 }
 const fullscreen=(p,bindings,view,loadOp='clear')=>{
   const pass=encoder.beginRenderPass({colorAttachments:[{view,loadOp,storeOp:'store'}]})
   pass.setPipeline(p);pass.setBindGroup(0,bindings);pass.draw(3);pass.end()
 }
 for(let i=0;i<(offsets?.length||1);i++){
   if(offsets)encoder.copyBufferToBuffer(subframes,144*i,ubo,0,144)
   render(pipe,mainBind,depth.createView(),true)
   fullscreen(shadePipe,shadeBind,localShade.createView())
   if(offsets)fullscreen(exposeFilm,filmBind,negative.createView(),(i||slice)?'load':'clear')
   else fullscreen(postPipe,postBind,final)
 }
 if(offsets&&slice===shutter-1)fullscreen(resolveFilm,developBind,final)
 const receive=!state.print&&chart(encoder,state.touch,{angle,pitch,dist,at,eye,eva,crop,hair,mode,time})
 // The full mesh is only copied for an explicit modelling check.
 let readback
 if(state.readPose){
   const size=16*(end-begin)
   readback=dev.createBuffer({size,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
   encoder.copyBufferToBuffer(cloth,0,readback,0,size)
 }
 const readDraft=state.guides&&readSections(encoder,eva,begin,mode,state.print,bones,state.links)
 dev.queue.submit([encoder.finish()])
 if(receive)void receive()
 if(state.measure)state.measure(dev.queue.onSubmittedWorkDone())
 if(readback)state.readPose(readback.mapAsync(GPUMapMode.READ).then(()=>{
   const snapshot=readback.getMappedRange().slice()
   readback.unmap();readback.destroy()
   return snapshot
 }))
 if(readDraft)return readDraft()
 }
}
