import {shankRise,plus,minus,scale,dot,cross,unit,closeLids,digitControls} from './motion.js'
import {GUIDES,NODES} from './hair.js'
export function createTouch(canvas){
 const {min,max,sqrt,abs,hypot,exp,sin,cos}=Math
 const bound=(x,k)=>min(k,max(-k,x))
 // A point on a posed segment transformed into world space
 function bonePoint(b,i,x,y,z){
   const k=i*16
   return [b[k]*x+b[k+4]*y+b[k+8]*z+b[k+12],
           b[k+1]*x+b[k+5]*y+b[k+9]*z+b[k+13],
           b[k+2]*x+b[k+6]*y+b[k+10]*z+b[k+14]]
 }
 let current,active=null,lastPointer,blink=[0,0],time=0,prevHead=0
 let target={},value={}
 const features=['yaw','pitch','tilt','jaw','smile','brow','torso','lean','pelvis','orbit','pendantL','pendantR','pendantPitchL','pendantPitchR','gazeX','gazeY','roll','toeL','toeR']
 for(let suffix of ['L','R'])for(let part of ['armX','armY','armZ','legX','legY','legZ','curl','pinch',...digitControls,'ankle','elbow','twist'])features.push(part+suffix)
 for(let key of features)target[key]=value[key]=0
 const api={value,target,follow:true,hold:false,enabled:true,blink:[0,0],pupil:0,solo:null,bend,reset,observe,surface,advance,eyeOffset,earSide,handPoint,begin,move,end,hover,pick,leave(){lastPointer=null},gust(sign){current?.hair.blow(sign)}}
 let rect
 function observe(snapshot){
   current=snapshot;rect=canvas.getBoundingClientRect()
   const b=snapshot.bones,dir=unit(minus(snapshot.at,snapshot.eye))
   current.forward=dir;current.right=unit(cross(dir,snapshot.viewUp??[0,1,0]));current.up=cross(current.right,dir)
   current.tan=Math.tan(snapshot.fov*.5)
   current.head=bonePoint(b,2,0,161,8)
 }
 // Map a picked point to the moving skull for ear inspection.
 function earSide(hit){
   if(!hit||!current)return 0
   if(hit.key==='earL')return -1
   if(hit.key==='earR')return 1
   if(hit.key!=='head')return 0
   const b=current.bones
   const p=hit.point.map((v,i)=>v-b[44+i])
   const [x,y,z]=[32,36,40].map(i=>b[i]*p[0]+b[i+1]*p[1]+b[i+2]*p[2])
   return abs(x)>6.3&&((y-159.34)/2.68)**2+((z+.164*(y-159.34))/1.77)**2<1?Math.sign(x):0
 }
 // Store the picked position on its moving phalanx. Reflect local X
 // into a common frame so switching hands retains the same detail.
 function handPoint(hit,side){
   if(!current||!hit?.bone)return
   const right=side==='R',index=hit.bone-(right?25:3)
   if(index<2||index>16)return
   const b=current.bones,offset=hit.bone*16
   const p=hit.point.map((v,i)=>v-b[offset+12+i])
   const [x,y,z]=[0,4,8].map(j=>dot(p,b.slice(offset+j,offset+j+3)))
   return {index,x:right?x:-x,y,z}
 }
 function eyeOffset(dx,dy){
   if(!current)return
   const {bones,eye,at,right,up,tan}=current
   const unit=2*tan*hypot(...minus(at,eye))/Math.max(1,rect.height)
   const delta=scale(minus(scale(right,dx),scale(up,dy)),unit)
   return [32,36,40].map(i=>bones[i]*delta[0]+bones[i+1]*delta[1]+bones[i+2]*delta[2])
 }
 function project(p){
   let q=current.vp,x=p[0],y=p[1],z=p[2],d=q[3]*x+q[7]*y+q[11]*z+q[15]
   return [(1+(q[0]*x+q[4]*y+q[8]*z+q[12])/d)*rect.width*.5+rect.left,(1-(q[1]*x+q[5]*y+q[9]*z+q[13])/d)*rect.height*.5+rect.top,d]
 }
 // Match the regions emitted by controlRegion in the material pass.
 // The sphere and curve tests below also work while the camera moves
 // too far for the last asynchronously resolved image to be useful.
 const regions=[null,['head','Turn head'],['mouth','Smile up · jaw down'],
   ['eyeL','Blink · guide gaze'],['eyeR','Blink · guide gaze'],['brow','Raise brows'],
   ['earL','Swing earring'],['earR','Swing earring'],['torso','Turn torso'],['hips','Twist hips']]
 for(const [key,label] of [['arm','Lift arm'],['arm','Move elbow'],['arm','Pose wrist'],
   ['arm','Pose hand'],['curl','Curl fingers'],['leg','Lift leg'],['leg','Pose boot'],['toe','Tilt boot']]){
   regions.push([key+'L',label],[key+'R',label])
 }
 regions.push(['orb','Spin orrery'])
 let pixels
 function surface(snapshot){
   if(!pixels||snapshot.frame>pixels.frame)pixels=snapshot
 }
 function fromImage(x,y,ray){
   const a=pixels,c=current
   if(!a||a.hair!==c.hair||a.eva!==c.eva||a.crop!==c.crop||a.mode!==c.mode||
      c.frame-a.frame>10||abs(a.time-c.time)>.135)return
   const vx=minus(c.eye,a.eye),shift=minus(c.at,a.at)
   if(dot(vx,vx)>.0012*a.dist*a.dist||dot(shift,shift)>.0001*a.dist*a.dist)return
   const ix=Math.floor((x-rect.left)*a.w/(rect.width*a.step))
   const iy=Math.floor((y-rect.top)*a.h/(rect.height*a.step))
   if(ix<0||iy<0||ix>=a.width||iy>=a.height)return null
   let packed=a.array[ix+a.width*iy]
   if(!(packed&65535)){
     // A small tolerance near the silhouette keeps a thin accessory
     // and the last few strands easy to grab against the background.
     for(let dist=1;dist<=2&&!(packed&65535);dist++){
       for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
         if(i*i+j*j!==dist||ix+i<0||ix+i>=a.width||iy+j<0||iy+j>=a.height)continue
         const sample=a.array[ix+i+a.width*(iy+j)]
         if(sample&65535)packed=sample
       }
     }
   }
   const code=packed&65535
   if(!code)return null
   const lens=a.dist+((packed>>>16)-32768)/64
   const depth=lens/max(.1,dot(ray,c.forward))
   if(!(depth>.05))return
   const position=plus(c.eye,scale(ray,depth)),unit=2*depth*c.tan/rect.height
   let region=code&31,index=-1
   const patch=code>=32768?(code>>5)&1023:0
   if(code<32768){
     const g=Math.floor((code-1)/NODES),node=(code-1)%NODES
     if(g>=GUIDES)return
     if(node<c.hair.pin[g]-1)region=1
     else {
       index=g*NODES+max(node,c.hair.pin[g])
       const tuck=c.hair.family[g]===2&&c.hair.rest[index*4+1]>147
       const label=tuck?(c.hair.tuck>.5?'Pull forward to release':'Sweep back to tuck'):'Pull hair'
       return {key:'hair',label,index,depth,point:position,scale:unit,visible:true}
     }
   }
   const pair=regions[region]
   if(!pair)return
   const label=api.solo&&pair[0]==='curl'+api.solo.side?'Bend '+api.solo.name:pair[1]
   return {key:pair[0],label,area:patch>=312?(patch-512)*.5:null,bone:patch<64?patch:0,index,depth,point:position,scale:unit,visible:true}
 }
 function pick(x,y){
   if(!current||!api.enabled)return null
   let {bones:b,eye,forward,right,up,tan,hair}=current
   let sx=(x-rect.left-rect.width*.5*(1+(current.shiftX||0)))*2*tan/rect.height,sy=-(y-rect.top-rect.height/2)*2*tan/rect.height-current.gate*tan
   let ray=unit(plus(forward,plus(scale(right,sx),scale(up,sy))))
   const visible=fromImage(x,y,ray)
   // The fine pass also draws fractional coverage without writing
   // depth. A loose hair can lie between the ray and a visible cheek
   // even if the opaque core is narrower than one sample.
   const sampled=visible!==undefined
   if(visible&&(/^(hair|eye|ear|mouth|orb)/.test(visible.key)||current.crop))return visible
   let best=visible?.depth??1e5,hit=visible??null
   if(hit?.key==='brow')best-=.164
   if(visible===undefined){
     function test(key,label,c,r,bias=0,index=-1){
       let dx=c[0]-eye[0],dy=c[1]-eye[1],dz=c[2]-eye[2],depth=dx*ray[0]+dy*ray[1]+dz*ray[2]
       if(depth<.2||depth-r-bias>best)return
       const delta=r*r-(dx*dx+dy*dy+dz*dz-depth*depth)
       if(delta<0)return
       let score=depth-sqrt(delta)-bias
       if(score<best){
         best=score;hit={key,label,index,depth,point:plus(eye,scale(ray,depth)),scale:2*depth*tan/rect.height}
       }
     }
     const sphere=(key,label,i,x,y,z,r,bias)=>test(key,label,bonePoint(b,i,x,y,z),r,bias)
     sphere('head','Turn head',2,0,162,-.7,8.26)
     sphere('head','Turn head',2,0,162,3.4,6.38)
     sphere('head','Turn head',2,0,156,3.1,5.94)
     sphere('head','Turn head',2,0,158.1,8.6,2.24)
     sphere('mouth','Smile up · jaw down',2,0,154.646,8.44,1.62,1.18)
     sphere('torso','Turn torso',1,0,145,0,8.37)
     for(let s of [-1,1]){
       let id=s<0?'L':'R',arm=s<0?3:25,thigh=s<0?50:51
       sphere('mouth','Smile up · jaw down',2,s*1.83,154.796,8.31,1.16,1.36)
       sphere('eye'+id,'Blink · guide gaze',2,s*3.05,160.86,7.87,1.06,2.18)
       sphere('brow','Raise brows',2,s*3,162.68,8.12,1.08,1.1)
       sphere('ear'+id,'Swing earring',2,s*7.723,156.21,.55,1.31)
       sphere('arm'+id,'Lift arm',arm,s*(13.72),138,0,current.eva?7.76:5.69)
       for(let i=0;i<5;i++){
         sphere('arm'+id,'Move elbow',arm,s*(14.81+i*.8375),132-i*5.2675,.3,current.eva?6:4.49)
         sphere('arm'+id,'Pose wrist',arm+1,s*(18.16+i*1.21),110.93-i*6.1275,.66+i*.485,current.eva?5.56:4.17)
       }
       sphere('arm'+id,'Pose hand',arm+2,s*23,76,2.7,5.53)
       sphere('curl'+id,'Curl fingers',arm+2,s*22.3,70,2.7,5.03,.4)
       for(let i=0;i<7;i++){
         sphere('leg'+id,'Lift leg',thigh,s*(8.6+.38*i),87.2-i*6.2,0,8.22-i*.21)
         sphere('leg'+id,'Pose boot',thigh+2,s*12,45-i*(5.95+shankRise/6),-1,6.85)
       }
       sphere('leg'+id,'Pose boot',thigh+11,s*12.5,7-shankRise,7,8.7)
       sphere('toe'+id,'Tilt boot',thigh+11,s*12.5,5-shankRise,12,5.81,.2)
       sphere('hips','Twist hips',0,s*6.6,100,-.8,10.47)
       sphere('hips','Twist hips',0,s*8.34,90.2,-6.64,8.65)
       for(let h of [111,122,132])sphere('torso','Turn torso',1,s*6.4,h,0,12.27)
       sphere('torso','Turn torso',1,s*7.6,127,-10.22,9.59)
     }
     if(current.k>.1)test('orb','Spin orrery',bonePoint(b,55,0,0,0),7.6*current.k)
   }
   if(current.crop)return hit
   const p=hair.positions
   // Test the visible span between nodes. A fixed ball on every
   // particle misses the long gaps at the ends and steals eye and
   // earring hits near short temple hairs. Keep the finger allowance
   // in screen pixels until the camera reaches a full-body distance.
   const margin=2*tan/rect.height
   const ax=ray[0],ay=ray[1],az=ray[2]
   for(let g=0;g<GUIDES;g++){
     const short=hair.family[g]<2
     for(let j=hair.pin[g];j<NODES;j++){
       const i=g*NODES+j,k=i*4
       const x=p[k-4],y=p[k-3],z=p[k-2]
       const vx=p[k]-x,vy=p[k+1]-y,vz=p[k+2]-z
       const dx=x-eye[0],dy=y-eye[1],dz=z-eye[2]
       const base=dx*ax+dy*ay+dz*az
       const along=vx*ax+vy*ay+vz*az
       const span=vx*vx+vy*vy+vz*vz-along*along
       const a=min(1,max(0,(base*along-dx*vx-dy*vy-dz*vz)/max(.00001,span)))
       const depth=base+a*along
       if(depth<.2||depth-2.65>best)continue
       const v=dx+a*vx-ax*depth,u=dy+a*vy-ay*depth,w=dz+a*vz-az*depth
       const fat=p[k+3]
       const radius=sampled?.096+fat*.949+min(.31,depth*margin*1.24):
          (short?.179:.261)+fat*1.11+min(short?.43:.659,depth*margin*4.3)
       const d=radius*radius-(v*v+u*u+w*w)
       if(d<0)continue
       const bias=short?.474:.381
       const score=sampled?depth-.49*sqrt(d)-.04:depth-sqrt(d)-bias
       if(score>=best)continue
       best=score
       const index=j>hair.pin[g]&&a<.5?i-1:i
       const canTuck=hair.family[g]===2&&hair.rest[index*4+1]>147
       const label=canTuck?(hair.tuck>.5?'Pull forward to release':'Sweep back to tuck'):'Pull hair'
       hit={key:'hair',label,index,depth,point:plus(eye,scale(ray,depth)),scale:depth*margin,visible:sampled?'fibre':false}
     }
   }
   return hit
 }
 let tracking=false
 function advance(dt,state,watch=true){
   time+=dt
   if(!current)return false
   let moving=active!==null
   let b=current.bones
   let faceDir=unit(minus(current.eye,current.head))
   let front=faceDir[0]*b[40]+faceDir[1]*b[41]+faceDir[2]*b[42]
   if(watch&&lastPointer&&api.follow&&front>.1&&!active&&time-lastPointer.t<3.4&&!(state.follow===4&&state.dist<24)){
     tracking=true
     let [x,y,d]=project(current.head)
     // Let attention settle back on the viewer after the pointer stops.
     // While she looks at us the cursor shares the available eye travel.
     const age=time-lastPointer.t
     const u=max(0,min(1,(age-.67)/.85))
     const fade=state.presence?max(0,min(1,(front-.47)/.382))*(1.-u*u*(3.-2.*u)):1
     target.gazeX=fade*bound((lastPointer.x-x)/rect.height*(state.presence?22:32),state.presence?9:14)
     target.gazeY=fade*bound((lastPointer.y-y)/rect.height*(state.presence?15:21),state.presence?5:7)
   }else if(active){
     tracking=false
   }else if(!watch&&tracking){
     // Keep the last expression fixed while inspecting it. Explicit
     // eye, hair and pose gestures work independently of playback.
     target.gazeX=value.gazeX;target.gazeY=value.gazeY
   }else{
     tracking=false;target.gazeX=target.gazeY=0
   }
   for(let key of features){
     let rate=key.startsWith('gaze')?23:active?18:6.2
     const delta=target[key]-value[key]
     if(abs(delta)>.00001)moving=true
     // Both directions take the same time. Easing happens per joint in the rig.
     value[key]+=key.startsWith('pinch')?max(-1.84*dt,min(1.84*dt,delta)):delta*(1-exp(-dt*rate))
   }
   for(let i=0;i<2;i++){
     let t=time-blink[i]
     if(blink[i]&&t<.39)moving=true
     api.blink[i]=blink[i]?closeLids(t-.078,.078,.225,.026):0
   }
   const speed=bound((b[40]-prevHead)/max(.005,dt),3)
   prevHead=b[40]
   for(let id of ['L','R']){
     if(active?.key==='ear'+id)continue
     // Resolve the two swing axes independently. The closed-form
     // damped oscillator stays stable even on long frames.
     const omega=12.,drag=2.186,e=exp(-drag*dt)
     const a=cos(omega*dt),w=sin(omega*dt)/omega
     for(let axis of ['','Pitch']){
       const k='pendant'+axis+id,v='velocity'+axis+id
       const x=value[k],u=(api[v]||0)+speed*(axis?1.82:3.91)*dt
       api[v]=e*((a-drag*w)*u-(omega*omega+drag*drag)*w*x)
       target[k]=value[k]=bound(e*((a+drag*w)*x+w*u),.99)
       if(abs(x)>.00029||abs(u)>.003)moving=true
     }
   }
   return moving
 }
 function reset(){
   current?.hair.release()
   api.anchor=null
   for(let k of features)target[k]=value[k]=0
   tracking=false;blink=[0,0];active=null;api.velocityL=api.velocityR=api.velocityPitchL=api.velocityPitchR=0;lastPointer=null
 }
 function hover(x,y){
   let contact=pick(x,y)
   if(contact?.key==='hair'&&lastPointer&&time-lastPointer.t<.12){
     const dir=plus(scale(current.right,(x-lastPointer.x)*contact.scale),scale(current.up,(lastPointer.y-y)*contact.scale))
     current.hair.brush(contact.index,dir)
   }
   lastPointer={x,y,t:time};return contact
 }
 // The range control and pointer use the same five tendon targets.
 // Closing or opening the whole hand carries a custom pose smoothly to
 // the chosen endpoint. In detail view only the picked digit is driven.
 function bend(id,next,from=target){
   const key='curl'+id,home=from[key]
   const v=max(-.21,min(.94,next))
   if(api.solo?.side===id)target[api.solo.key]=v-target[key]
   else{
     const end=v>home?.94:-.21
     const retain=v===home?1:(end-v)/(end-home)
     for(const name of digitControls)target[name+id]=retain*from[name+id]
     target[key]=v
   }
   if(api.anchor){
     api.anchor[key]=target[key]
     for(const name of digitControls)api.anchor[name+id]=target[name+id]
   }
 }
 function begin(x,y){
   lastPointer=null
   let h=pick(x,y)
   if(!h)return null
   active={...h,x,y,base:{...(h.key.startsWith('curl')?target:value)},right:current.right,up:current.up}
   if(h.key=='hair')current.hair.grabAt(h.index,[0,0,0])
   if(h.key.startsWith('eye'))blink[h.key.endsWith('L')?0:1]=time
   return h
 }
 function move(x,y){
   if(!active)return
   let {key,base,right,up}=active,dx=(x-active.x)*active.scale,dy=(active.y-y)*active.scale
   let delta=plus(scale(right,dx),scale(up,dy))
   let id=key.slice(-1)
   if(key=='hair'){current.hair.move(delta.map(v=>bound(v,55)));return}
   if(key=='head'){
     target.yaw=bound(base.yaw+dx*.08,1.05);target.pitch=bound(base.pitch-dy*.061,.49);target.tilt=bound(-dx*.009,.17)
   }else if(key.startsWith('eye')){
     target.gazeX=bound(dx*6,17);target.gazeY=bound(-dy*6,9)
    }else if(key=='mouth'){
     target.jaw=bound(base.jaw+max(0,-dy)*.71-min(.095,max(0,dy)*.061),1)
     target.smile=bound(base.smile+max(0,dy)*.74+dx*.43,1.17)
   }
   else if(key=='brow')target.brow=bound(base.brow+dy*1.12,1.36)
   else if(key=='torso'){
     target.torso=bound(base.torso+.041*dx,.72);target.lean=bound(base.lean+dy*.013,.18)
   }else if(key=='hips')target.pelvis=bound(base.pelvis+.038*dx,.52)
   else if(key=='orb')target.orbit=base.orbit+.32*dx-.18*dy
   else if(key.startsWith('ear')){
     // A profile drag moves the bottom of the loop forward or back.
     // In a front view the same drag swings it out from the lobe.
     const b=current.bones
     const resolve=i=>delta[0]*b[i]+delta[1]*b[i+1]+delta[2]*b[i+2]
     target['pendant'+id]=bound(base['pendant'+id]+.525*resolve(32),.95)
     target['pendantPitch'+id]=bound(base['pendantPitch'+id]-.525*resolve(40),.95)
     api['velocity'+id]=api['velocityPitch'+id]=0
   }
   else if(key.startsWith('curl')){
     const solo=api.solo?.side===id?api.solo.key:null
     const amount=solo?(active.y-y)*3.6/rect.height:dy*.15
     bend(id,base[key]+(solo?base[solo]:0)+amount,base)
   }
   else if(key.startsWith('toe'))target['toe'+id]=bound(base['toe'+id]-dy*.078,.52)
   else{
     let type=key.slice(0,3),b=current.bones
     for(let j=0;j<3;j++){
       let q=type+'XYZ'[j]+id
       let d=delta[0]*b[4*j]+delta[1]*b[4*j+1]+delta[2]*b[4*j+2]
       target[q]=bound(base[q]+d,106)
     }
   }
 }
 function end(){
   if(!active)return
   let k=active.key,id=k.slice(-1)
   if(k=='hair'){
     const tuck=current.hair.release()
     if(tuck!=null)api.onTuck?.(tuck)
   }
   else if(!api.hold||k.startsWith('eye')){
     // A close-up can be posed before the first drag. Release to its
     // starting pose, preserving the last grip selected in the hand study.
     for(let key of features)if(!key.startsWith('pendant'))target[key]=api.anchor?.[key]??0
   }
   active=null
 }
 return api
}
