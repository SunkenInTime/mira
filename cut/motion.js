import {applySomaPose,somaTakes} from './soma.js'
import {gestureAt,gestureTurn} from './gestures.js'
const {sin,cos,PI,sqrt,hypot,min,max,abs,exp}=Math
export const plus=(a,b)=>a.map((e,i)=>e+b[i]),minus=(a,b)=>a.map((e,i)=>e-b[i]),scale=(a,k)=>a.map(e=>e*k),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),unit=a=>scale(a,1/(hypot(...a)||1)),cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
export const mix=(a,b,t)=>a+(b-a)*t,blend=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t))
export const smooth=(a,b,t)=>{let u=min(1,max(0,(t-a)/(b-a)));return u*u*(3-2*u)}
const ID=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]
const frame=(x,y,z,p=[0,0,0])=>[...x,0,...y,0,...z,0,...p,1]
const T=p=>[...ID.slice(0,12),...p,1]
const rx=a=>frame([1,0,0],[0,cos(a),sin(a)],[0,-sin(a),cos(a)])
const ry=a=>frame([cos(a),0,-sin(a)],[0,1,0],[sin(a),0,cos(a)])
const rz=a=>frame([cos(a),sin(a),0],[-sin(a),cos(a),0],[0,0,1])
export const mult=(a,b)=>b.map((_,i)=>{let k=i%4,j=i-k;return a[k]*b[j]+a[k+4]*b[j+1]+a[k+8]*b[j+2]+a[k+12]*b[j+3]})
const combine=(...m)=>m.reduce(mult)
const point=(M,p)=>plus(M.slice(12,15),p.reduce((r,v,i)=>plus(r,scale(M.slice(i*4,i*4+3),v)),[0,0,0]))
const around=(p,...m)=>combine(T(p),...m,T(scale(p,-1)))
function basis(from,to,side){
 let y=unit(minus(from,to)),z=unit(cross(side,y)),x=cross(y,z);return frame(x,y,z)
}
function transpose(m){return m.map((_,i)=>m[4*(i%4)+(i>>2)])}
function along(p,q,a,b,side){
 let old=basis(p,q,[1,0,0]),next=basis(a,b,side)
 return combine(T(a),next,transpose(old),T(scale(p,-1)))
}
export function camera(eye,at,aspect,F,span=0,up=[0,1,0]){
 let z=unit(minus(eye,at)),x=unit(cross(up,z)),y=cross(z,x)
 let view=mult(transpose(frame(x,y,z)),T(scale(eye,-1)))
 let f=1/Math.tan(F/2),n=1,r=1300
 return mult(span?[1/span,0,0,0,0,1/span,0,0,0,0,-1/350,0,0,0,0,1]:[f/aspect,0,0,0,0,f,0,0,0,0,r/(n-r),-1,0,0,r*n/(n-r),0],view)
}
// Start square to the actual plane of flexion. After that, only track
// the joint centre. This preserves the viewer's orbit through extension,
// where the hinge normal can reverse or cease to exist.
export function jointFrame(bones,body,joint,turn=0,back=false,precision=false,focus=null){
 const right=joint.endsWith('R'),sign=right?1:-1,arm=joint.startsWith('e')
 const matrix=id=>bones.slice(16*id,16*id+16)
 if(joint.startsWith('h')){
   const target=focus&&point(matrix((right?25:3)+focus.index),[sign*focus.x,focus.y,focus.z])
   // Reframe with the fingertips as they cross the palm. Following
   // only the wrist loses the tips of the outstretched fingers.
   if(back){
     const hand=point(matrix(right?27:5),[sign*24,73.55,3.1])
     const nail=point(matrix(right?33:11),[sign*21,65.68,3.7])
     return {at:target||blend(hand,nail,.4),angle:1.41*sign,pitch:right?.11:.171}
   }
   if(precision){
     // On the thumb side the supporting fingers no longer hide contact.
     const wrist=point(matrix(right?27:5),[sign*21.5,74.16,3.09])
     const index=point(matrix(right?30:8),[sign*20.24,65.21,5.98])
     const middle=point(matrix(right?33:11),[sign*21,65.6,3.7])
     const at=target||blend(wrist,blend(index,middle,.43),.43)
     return {at,angle:-.762*sign,pitch:.69}
   }
   const palm=point(matrix(right?27:5),[sign*20.98,74.46,3.12])
   const tip=point(matrix(right?33:11),[sign*21.62,64.61,3.63])
   return {at:target||blend(palm,tip,.274),angle:-.622*sign,pitch:-.422}
 }
 const a=arm?(right?25:3):(right?51:50)
 const A=matrix(a),B=matrix(arm?a+1:a+2)
 const centre=point(A,arm?[sign*18.16,110.93,.66]:[sign*9.71,52.77,.6])
 const u=arm?unit(minus(point(A,[sign*13.72,138.87,-.4]),centre)):A.slice(4,7)
 const v=arm?unit(minus(centre,point(B,[sign*23,86.42,2.6]))):B.slice(4,7)
 const bend=Math.acos(min(1,max(-1,dot(u,v))))
 const reach=smooth(.04,1.44,bend)*(arm?4.46:6.4)
 const inward=unit(minus(u,v))
 const at=plus(centre,scale(inward,reach))
 const axis=bend<.001?scale(A.slice(0,3),sign):unit(cross(v,u))
 const outward=dot(axis,minus(centre,body))<0?scale(axis,-1):axis
 const ray=unit(plus(scale(outward,cos(turn)),scale(inward,sin(turn))))
 return {at,angle:Math.atan2(ray[0],ray[2]),pitch:Math.asin(ray[1]),degrees:180/PI*bend}
}
// A fast downstroke, contact, then a slower return with a long tail.
// Time zero is first contact between the palpebral margins.
export function closeLids(delta,drop=.084,rise=.214,hold=.016){
 if(delta<=-drop||delta>=rise+hold)return 0
 if(delta<=0)return smooth(-drop,0,delta)
 const t=max(0,(delta-hold)/rise)
 return (1-t)**3*(1+3*t)
}
// Sixteen-second silent acting beat. An interrupted gaze, assessment, recognition,
// then a breath out. Separate timing for eye, head, upper body and expression.
export function performanceAt(t){
 const ease=(s,e)=>smooth(s,e,t)
 const hold=(s,e,a,b)=>ease(s,e)*(1-ease(a,b))
 const hit=(m,w)=>exp(-(((t-m)/w)**2))
 const worry=hold(.34,2.18,4.72,6.08),caught=hold(4.68,4.94,6.31,7.43)
 const recognize=hold(7.54,8.58,10.93,13.06),relief=hold(8.15,10.56,12,15.24)
 const listen=hold(1.51,3.23,4.81,6.18), glance=hold(5.,5.75,7.48,8.79)
 const exhale=hold(9.41,10.02,10.47,11.32)
 // Recognition first appears in the eyes. One corner catches, then
 // the lips part on the next breath. Let the cheeks release last.
 const warmth=hold(8.819,9.694,11.21,12.442)
 const catchLight=hold(8.57,9.46,11.52,13.216)
 const reply=.845*hit(9.781,.421)+hit(10.903,.463)
 const saccade=hold(1.31,1.408,2.7,3.26),near=hold(4.63,4.73,5.22,5.91)
 let blink=0
 for(let [a,b] of [[1.08,.175],[4.46,.141],[6.84,.128],[7.32,.18],[10.442,.226],[13.47,.214],[15.08,.12]]){
  blink=max(blink,closeLids(t-a,.079,b*1.21,.019))
 }
 return {
  attend:hold(7.83,8.014,11.73,12.62),
  yaw:-.12+.055*sin(PI*t/4)-.505*listen+.387*glance+.154*recognize+.041*hit(6.31,.41),
  pitch:.074+.132*worry-.218*caught-.101*recognize+.128*hit(10.451,.372)-.076*hit(11.317,.658)+.035*sin(t*PI*.75),
  roll:-.029-.087*listen+.067*glance+.11*relief+.014*sin(PI*t*.5),
  gazeX:-4.7-9*saccade+6.7*listen+17.8*near+5.6*glance-5.1*hold(7.4,7.48,9.2,9.95)+2.2*hold(10.71,10.77,12.2,12.28),
  gazeY:2.9+4.1*worry-10*near-6.14*caught-3.3*recognize+6.8*hit(10.61,.72),
  breath:sin(PI*t*.5)*.52+.63*caught-.71*exhale,
  smile:-.19*worry-.14*caught+.163*recognize+.318*relief+.229*warmth+.14*reply,
  open:.024+.083*hit(1.98,.49)+.403*hold(4.71,5.14,6.19,7.39)+.009*warmth+.042*exhale+.014*hit(10.914,.268)+.018*sin(t*PI*.75),
  squeeze:.31*worry-.108*caught+.041*recognize+.134*catchLight+.136*reply+.08*hit(10.33,.389),
  brow:-.31*worry+.807*caught+.218*recognize+.151*hit(8.741,.276)-.129*hit(10.483,.31)+.103*hit(12.08,.63),
  furrow:.79*worry+.29*caught-.16*relief,
  asym:.35*listen+.62*glance-.201*relief+.477*hit(9.13,.445)-.243*hit(11.251,.51),
  torso:-.113*listen+.073*glance+.039*recognize,blink,
  pulse:.16+.57*hit(4.72,.24)+.27*hit(5.21,.14)+.47*hit(8.1,1.68),
  drift:hold(1,7.1,11.7,16)
 }
}
// Segment weights follow de Leva's adjusted estimates. Split the torso
// across the animated spine and use paired samples for the long bones.
// This cloud supplies the live balance point as well as the offline
// moment-of-inertia and angular momentum calculation.
// Extra length is distributed along the shank. The foot keeps its
// own pattern, toe rocker and ankle centre in both outfits.
export const shankRise=2.24
const legHeight=h=>h-shankRise*(1-smooth(16.7,45,h))
function inertialSamples(eva){
 const samples=[]
 const add=(id,w,x,y,z)=>samples.push([id,w,x,y,z])
 const hoop=(id,w,y,z,rx,rz)=>{
   for(let s of [-1,1])for(let f of [-1,1])add(id,.25*w,s*rx,y,z+f*rz)
 }
 hoop(0,13.74,98.67,-.96,8.06,5.95)
 hoop(22,6.33,110.,.22,6.34,4.03)
 hoop(23,5.54,119.36,.06,6.7,4.53)
 hoop(1,10.73,129.12,1.13,7.72,5.26)
 hoop(1,6.23,139.31,.42,8.42,4.48)
 hoop(2,2.68,153.55,-.71,2.97,3.74)
 hoop(2,4,164.97,-.53,3.72,5.54)
 for(let j=0;j<2;j++){
   const s=j===0?-1:1,b=j===0?3:25
   const mark=(n,w,co,arm,r)=>{
     for(let k of [-1,1])add(n,w*.5,s*co[0]+s*r*k,co[1]+arm*k,co[2])
   }
   mark(b,2.55,[16.2,124.76,.25],7.521,-1.29)
   mark(b+1,1.38,[20.23,103.26,1.52],6.42,-1.31)
   mark(b+2,.56,[22.76,73.9,3.2],4.43,.16)
   mark(50+j,14.78,[8.72,76.64,.02],12.25,-.77)
   mark(52+j,4.81,[10.85,legHeight(35.68),-.71],10.64+.425*shankRise,-.85)
   add(61+j,.645,s*12.5,8.42-shankRise,-.53)
   add(61+j,.645,s*12.5,3.02-shankRise,eva?12.24:10.51)
 }
 if(eva){
   hoop(1,6.3,122.,-18.7,8.,4.)
   hoop(2,2.65,160.6,0.,8.22,7.96)
 }
 return samples
}
export const massCloud=[inertialSamples(false),inertialSamples(true)]
function balanceCentre(bones,eva){
 let x=0,y=0,z=0,m=0
 for(let [i,w,u,v,d] of massCloud[+eva]){
   const b=bones[i]
   m+=w
   x+=w*(u*b[0]+v*b[4]+d*b[8]+b[12])
   y+=w*(u*b[1]+v*b[5]+d*b[9]+b[13])
   z+=w*(u*b[2]+v*b[6]+d*b[10]+b[14])
 }
 return [x/m,y/m,z/m]
}
// The heel and shank are stiff. Across the ball the sole follows an
// arc of constant curvature, then its tangent to the tip. The neutral
// axis is the bottom of the tread. Match the development in stage.wgsl.
const forefoot=[[6.17,4.58,.427,.71],[7.02,5.75,.184,.354]]
function flexSole(z,y,flex,line){
 if(z<=line[0]||flex<1e-6)return [z,y]
 const run=min(line[1],z-line[0]),after=z-line[0]-run
 const a=flex*run/line[1],s=sin(a),c=cos(a)
 return [line[0]+run*s/a+after*c-y*s,run*2*sin(.5*a)**2/a+after*s+y*c]
}
// Develop the moving contact line along the floor. At each edge in
// the convex hull, find the angle at which its two endpoints share
// the load. Their separation then is the actual distance travelled.
function shoeLast(stations,eva=false){
 const line=forefoot[+eva]
 const deflection=p=>line[2]*Math.tanh(max(0,p)*line[3]/line[2])
 let arc=0,loaded=0,zero=0
 const cuts=stations.map(([z,h],i)=>{
   const [q,y]=stations[max(i-1,0)]
   const a=i?Math.atan2(h-y,z-q):-PI
   let limit=a
   if(i){
     const d=hypot(z-q,h-y)
     arc+=d
     if(a>0&&z>line[0]){
       let lo=a,hi=a+line[2],len=d
       for(let n=0;n<24;n++){
         limit=(lo+hi)/2
         const f=deflection(limit)
         const [p,v]=flexSole(z,h,f,line),[r,w]=flexSole(q,y,f,line)
         len=hypot(p-r,v-w)
         if(Math.atan2(v-w,p-r)<limit)hi=limit;else lo=limit
       }
       loaded+=len
     }else loaded+=d
   }
   if(a<=0)zero=arc-z
   return {z,h,a,limit,arc,loaded}
 })
 return (pitch,load=0)=>{
   const f=deflection(pitch)*load
   let k=0
   while(k+1<cuts.length&&pitch>mix(cuts[k+1].a,cuts[k+1].limit,load))k++
   const s=sin(pitch),c=cos(pitch)
   // After toe-off the forepart unloads. Test the neighbouring
   // stations so the rising foot clears the ground during recoil.
   const project=i=>{
     const cut=cuts[i],[z,h]=flexSole(cut.z,cut.h,f,line)
     return [(11-h)*c+z*s,(11-h)*s-z*c+mix(cut.arc,cut.loaded,load)-zero,f]
   }
   let point=project(k)
   if(load>0&&load<1){
     while(k>0){
       let q=project(k-1)
       if(q[0]<=point[0])break
       point=q;k--
     }
     while(k+1<cuts.length){
       let q=project(k+1)
       if(q[0]<=point[0])break
       point=q;k++
     }
   }
   return point
 }
}
// Trace the lower convex hull of the finished tread. A change of heel,
// toe rocker or tread thickness also changes the ankle's path.
function fitLast(pattern,eva=false){
 const samples=[]
 for(let i=0;i<pattern.length;i+=16){
   if(pattern[i+7]===62&&pattern[i+14]===0&&pattern[i+1]<4.3)
     samples.push([pattern[i+2],pattern[i+1]])
 }
 samples.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 const hull=[]
 for(let p of samples){
   if(hull.length&&hull[hull.length-1][0]===p[0])continue
   while(hull.length>=2){
     const a=hull[hull.length-2],b=hull[hull.length-1]
     if((p[1]-b[1])*(b[0]-a[0])>(p[0]-b[0])*(b[1]-a[1]))break
     hull.pop()
   }
   hull.push(p)
 }
 if(hull.length<2)throw Error('Missing heel or toe contact')
 return shoeLast(hull,eva)
}
export function fitFootwear(pilot,eva){
 pilotLast=fitLast(pilot)
 pressureLast=fitLast(eva,true)
}
// Approximation for animators sampling the skeleton before either
// mesh has loaded. The renderer calibrates both soles at startup.
let pilotLast=shoeLast([[-4.744,.02],[-4.16,.01],[9.31,.0021],[9.95,.017],
 [10.55,.067],[11.2,.152],[11.8,.265],[12.319,.436],[12.79,.622],[13.08,.854]])
let pressureLast=shoeLast([[-6.80224,.52735],[-6.70822,.47374],[-5.78211,.04172],
 [-5.66084,.01976],[-5.28892,.01263],[-3.43992,.00931],[-1.59092,.00706],[9.50308,0],
 [9.52092,0],[11.36992,.00877],[13.21892,.02328],[13.59084,.03042],[15.43984,.28065],
 [15.56111,.30257],[15.86672,.40069],[17.36822,1.35375],[17.46224,1.41501],
 [17.53554,1.48998],[17.63,1.61169]],true)
// The offline stride fit samples this same rolling contact function.
export function bootContact(eva,pitch,load){
 return (eva?pressureLast:pilotLast)(pitch,load)
}
// Timings and lengths are fitted independently to the two lasts.
// The pressure boot has a flat sole and a stiffer ankle. At the same
// cadence the pilot covers more ground, with a longer toe-off arc.
export const gaitCadence=.75

// Reproduce the pre-SOMA Stride on the same skeleton and clock.
// Distance covers a full left/right cycle. The Pilot takes a 74 cm
// step. The toe passes the standing ankle late, after the knee folds.
const priorFlightBoot={
 lane:3.41,widen:3.65,turn:.069,unload:.152,
 distance:147.98354,strike:37.48639,plant:.536,preload:.43368,peak:.64211,
 release:.88077,roll:.917,heel:.183,settle:.184,landing:.89478,
 lead:-.79389,clearance:5.50592,rock:5.27,advance:-.43537,pull:-.32228,
 lift:3.32057,catch:-1.18,liftPeak:.215,liftWidth:.173,carry:.09565
}
const priorPressureBoot={
 lane:6.64,widen:2.51,turn:.115,unload:.129,
 distance:99.5,strike:23.4569,plant:.568,preload:.4078,peak:.6767,
 release:.896,roll:.6666,heel:.083,settle:.156,landing:.9021,
 lead:-.1539,clearance:2.9752,rock:2.2995,advance:-.1858,pull:-.0254,
 lift:1.4551,catch:-.4,liftPeak:.221,liftWidth:.183,carry:0
}
// Each leg is solved from the loaded sole to the hip. The spine
// transmits the slow rise and fall with a lag, absorbing the sharper
// changes of height at heel strike instead of jolting the skull.
function pelvisHeight(phase,eva,thorax=false){
 const a=2*phase-(thorax?.096:0)
 const step=eva?-1.9123-1.0792*cos(a-.1501):-3.86107-2.84613*cos(a-.21098)
 const roll=(eva?.0905:-.18863)*cos(2*a)+(eva?.1894:.41669)*sin(2*a)
 const bounce=(eva?.0238:-.12668)*cos(3*a)+(eva?.1224:.23715)*sin(3*a)
 return thorax?step+.268*roll+.088*bounce:step+roll+bounce
}
function pelvisTravel(phase,eva){
 return (eva?-1.36:-2.25)*sin(2*phase)+(eva?.2591:1.94)*cos(2*phase)
}
function priorTorso(phase,eva,wave){
 const sway=sin(phase-.14),baseLean=.056+.0087*cos(2*phase-.589)
 const roll=(eva?.049:.072)*sway
 return {
   x:(eva?1.961:2.79)*sway,z:pelvisTravel(phase,eva),y:pelvisHeight(phase,eva),
   roll,yaw:-(eva?.158:.217)*cos(phase-.075),tilt:0,chest:(eva?.099:.143)*cos(phase-.29),
   rise:pelvisHeight(phase,eva,true)+(eva?.218:.994)*cos(2*phase-(eva?.196:.236)),
   lean:eva?baseLean:.146+.016*cos(2*phase-.264)+.004*wave,bank:-roll*.41,sway,baseLean
 }
}
function priorSwing(last,step,swing,sweep,eva){
 const v=smooth(0,1,swing)
 // Walk on an invisible moving belt. At both ends of flight the
 // derivative matches the stance speed, including the toe roll.
 const u=1-2*swing
 const advance=v+v*(1-v)*(last.lead+last.advance*u+last.pull*(u*u-.24)+last.carry*u*(u*u-.42))
 const uLift=min(1,max(0,(step-last.preload)/(last.peak-last.preload)))
 const startLift=uLift**3*(10-15*uLift+6*uLift*uLift)
 const pointFoot=last.roll*startLift*(1-smooth(last.peak,last.release,step))
 const land=(1-smooth(0,last.settle,step))+smooth(last.landing,1,step)
 const pitch=pointFoot-last.heel*land
 const load=1-smooth(last.plant,last.plant+last.unload,step)
 // Clear the supporting foot quickly after push-off and let the
 // heel lead as the foot reaches forward to take the next step.
 const pull=last.lift*exp(-(((swing-last.liftPeak)/last.liftWidth)**2))
 const catchStep=last.catch*exp(-(((swing-.779)/.152)**2))
 // Lift through the first part of swing and skim the deck at landing.
 const profile=eva?1:1+.85*u-.16*(u*u-.32)
 const air=(last.clearance+last.rock*cos(PI*swing)+pull+catchStep)*sweep*sweep*profile
 return {advance,pitch,load,air,side:.162+.046*sweep}
}

function fittedSwing(last,step,swing,sweep,pose){
 const advance=smooth(0,1,swing)+(swing*(1-swing))**2*strideArc(last.arc,swing)
 // The heel leaves the ground before the toe. Point the toe in
 // early swing, clearing it for the last third of the advance.
 const uLift=rollIn(last.preload,last.peak,step)
 const pointFoot=last.roll*uLift*(1-smooth(last.peak,last.release,step))+
   uLift*(1-uLift)*(last.rock[0]+last.rock[1]*(1-2*uLift))
 const contact=step<.2?step+1:step
 const land=smooth(last.landing,last.toe,contact)*(1-smooth(last.toe,1+last.settle,contact))
 const pitch=pointFoot-last.heel*land
 const load=1-rollIn(last.plant,last.plant+last.unload,step)
 const air=sweep*sweep*(1-exp(-24*swing))*strideArc(last.air,swing)
 return {advance,pitch,load,air,side:Math.tan(pose.turn)}
}

// Bake from original heel-strike poses and MotionBricks SOMA. The
// rotation and displacement channels below are cubic spline controls,
// scaled by 10,000. See lab9/stride.py for the pose and boot fits.
const flightBoot={
 distance:136,
 plant:0.551,
 lane:3.62,
 widen:3.15,
 turn:0.059,
 unload:0.161,
 strike:31.977363,
 preload:0.408226,
 peak:0.631616,
 roll:0.793489,
 release:0.839004,
 landing:0.871891,
 toe:0.978396,
 heel:0.184244,
 settle:0.096482,
 arc:[0.412929,1.554563,0.044889,-0.038164,0.297803],
 air:[9.617227,-2.229008,3.922929,1.585112,-2.013493],
 rock:[-0.348924,0.011077],
 controls:[
  [-9153,-54988,3522,-1776,119,85,880,82,930,-47907,-7190,-10621,-3272,-571,2092,1906,-659,678],
  [-2075,-53935,1548,-1749,374,141,889,-12,919,-50134,-8174,-10237,-3189,-510,2146,1891,-657,616],
  [5632,-53389,-248,-1635,604,166,842,-95,926,-49594,-7983,-9284,-3045,-309,2251,1841,-621,568],
  [13240,-49433,-979,-1448,764,145,737,-153,946,-46372,-6695,-7928,-2828,11,2401,1757,-557,541],
  [19988,-39320,-524,-1212,826,83,580,-180,974,-40956,-4785,-6362,-2526,420,2574,1651,-476,539],
  [25265,-27031,450,-946,791,3,389,-180,1004,-34172,-2856,-4697,-2133,893,2734,1536,-392,567],
  [28754,-17831,941,-669,683,-68,187,-165,1031,-27052,-1322,-2921,-1655,1414,2846,1426,-321,624],
  [30481,-12263,262,-390,546,-109,-6,-148,1054,-20681,-235,-942,-1111,1980,2890,1324,-271,703],
  [30764,-8888,-1494,-109,423,-113,-172,-144,1073,-16028,664,1292,-533,2593,2871,1221,-250,793],
  [30064,-8241,-3462,176,348,-94,-307,-160,1085,-13801,1694,3694,36,3250,2811,1103,-255,883],
  [28817,-10904,-4488,468,329,-72,-414,-192,1089,-14340,2969,6018,553,3934,2737,959,-281,965],
  [27273,-15905,-3804,767,350,-58,-503,-230,1083,-17563,4271,7937,979,4606,2669,792,-320,1038],
  [25419,-23454,-1504,1060,374,-55,-586,-258,1063,-22979,5152,9192,1286,5205,2615,621,-361,1107],
  [23007,-34721,1464,1330,360,-49,-670,-262,1032,-29763,5212,9719,1461,5663,2573,478,-397,1180],
  [19669,-46965,3794,1554,276,-26,-754,-232,994,-36883,4374,9685,1507,5914,2537,396,-423,1260],
  [15087,-54210,4521,1708,111,21,-830,-169,957,-43254,2998,9393,1438,5916,2503,394,-438,1345],
  [9153,-54988,3522,1776,-119,85,-880,-82,930,-47907,1735,9121,1273,5662,2467,472,-441,1428],
  [2075,-53935,1548,1749,-374,141,-889,12,919,-50134,1199,8969,1032,5186,2429,606,-435,1492],
  [-5632,-53389,-248,1635,-604,166,-842,95,926,-49594,1643,8798,732,4554,2392,764,-423,1526],
  [-13240,-49433,-979,1448,-764,145,-737,153,946,-46372,2811,8308,386,3854,2360,912,-405,1524],
  [-19988,-39320,-524,1212,-826,83,-580,180,974,-40956,4065,7210,1,3174,2335,1033,-382,1487],
  [-25265,-27031,450,946,-791,3,-389,180,1004,-34172,4719,5393,-416,2580,2315,1126,-357,1428],
  [-28754,-17831,941,669,-683,-68,-187,165,1031,-27052,4391,3002,-857,2107,2301,1202,-330,1357],
  [-30481,-12263,262,390,-546,-109,6,148,1054,-20681,3187,385,-1306,1750,2287,1278,-308,1288],
  [-30764,-8888,-1494,109,-423,-113,172,144,1073,-16028,1606,-2063,-1747,1475,2272,1363,-295,1226],
  [-30064,-8241,-3462,-176,-348,-94,307,160,1085,-13801,238,-4070,-2159,1234,2252,1459,-297,1169],
  [-28817,-10904,-4488,-468,-329,-72,414,192,1089,-14340,-575,-5585,-2520,981,2228,1558,-320,1112],
  [-27273,-15905,-3804,-767,-350,-58,503,230,1083,-17563,-925,-6749,-2817,689,2198,1652,-363,1050],
  [-25419,-23454,-1504,-1060,-374,-55,586,258,1063,-22979,-1246,-7770,-3041,361,2164,1734,-426,982],
  [-23007,-34721,1464,-1330,-360,-49,670,262,1032,-29763,-2031,-8773,-3192,24,2128,1801,-499,906],
  [-19669,-46965,3794,-1554,-276,-26,754,232,994,-36883,-3497,-9713,-3276,-275,2097,1854,-571,828],
  [-15087,-54210,4521,-1708,-111,21,830,169,957,-43254,-5413,-10403,-3301,-486,2080,1891,-628,750]
 ]
}
const pressureBoot={
 distance:108,
 plant:0.571,
 lane:6.41,
 widen:2.75,
 turn:0.112,
 unload:0.16,
 strike:24.425284,
 preload:0.402163,
 peak:0.644494,
 roll:0.676345,
 release:0.840831,
 landing:0.876054,
 toe:0.980844,
 heel:0.084321,
 settle:0.106048,
 arc:[0.518549,1.398656,-0.214715,-0.074792,0.144547],
 air:[6.173092,-2.377681,2.879199,-0.041661,-0.619922],
 rock:[-0.323838,0.237238],
 controls:[
  [-10037,-34572,2405,-1183,-60,47,777,67,508,-31474,-5653,-9493,-2955,-282,2542,2547,-605,850],
  [-4888,-33050,3678,-1255,104,67,796,-32,505,-33019,-6183,-9176,-2865,-185,2588,2544,-602,759],
  [621,-32444,4351,-1236,270,76,765,-129,512,-32937,-5837,-8276,-2722,2,2687,2502,-569,693],
  [6117,-31224,4561,-1144,404,65,682,-207,525,-31239,-4634,-6958,-2530,257,2833,2414,-514,653],
  [11223,-27684,4399,-1014,480,33,554,-256,539,-28186,-2939,-5473,-2292,555,3001,2285,-446,636],
  [15629,-22395,3823,-876,490,-13,396,-272,550,-24240,-1265,-4019,-2014,877,3155,2131,-377,640],
  [19144,-16923,2705,-752,442,-57,227,-263,559,-20004,-5,-2657,-1700,1214,3260,1970,-315,662],
  [21706,-12280,975,-648,362,-83,66,-240,566,-16121,755,-1294,-1358,1567,3298,1818,-267,696],
  [23367,-9236,-1225,-551,281,-85,-76,-218,573,-13184,1234,222,-998,1946,3274,1676,-235,740],
  [24233,-8338,-3494,-438,225,-66,-194,-208,581,-11638,1772,1983,-634,2354,3213,1535,-218,787],
  [24407,-9280,-5271,-285,209,-37,-291,-212,587,-11721,2575,3928,-286,2788,3138,1384,-212,835],
  [23938,-11788,-6047,-76,229,-11,-378,-227,588,-13418,3553,5840,27,3227,3069,1218,-216,880],
  [22800,-16742,-5579,185,263,5,-462,-241,580,-16472,4351,7437,286,3636,3012,1049,-225,926],
  [20908,-24344,-4007,478,284,12,-550,-240,564,-20417,4561,8507,473,3972,2967,902,-238,977],
  [18166,-31749,-1785,768,265,17,-639,-212,542,-24654,3987,9000,578,4191,2932,808,-252,1037],
  [14524,-35209,510,1014,189,28,-719,-153,522,-28536,2804,9037,597,4262,2902,787,-265,1108],
  [10037,-34572,2405,1183,60,47,-777,-67,508,-31474,1515,8821,532,4174,2876,844,-276,1183],
  [4888,-33050,3678,1255,-104,67,-796,32,505,-33019,699,8509,391,3940,2856,964,-281,1252],
  [-621,-32444,4351,1236,-270,76,-765,129,512,-32937,714,8117,186,3594,2840,1120,-279,1305],
  [-6117,-31224,4561,1144,-404,65,-682,207,525,-31239,1495,7514,-68,3184,2828,1283,-267,1334],
  [-11223,-27684,4399,1014,-480,33,-554,256,539,-28186,2582,6512,-358,2758,2821,1437,-245,1338],
  [-15629,-22395,3823,876,-490,-13,-396,272,550,-24240,3355,4996,-672,2355,2815,1578,-217,1326],
  [-19144,-16923,2705,752,-442,-57,-227,263,559,-20004,3353,3020,-1000,1997,2809,1712,-188,1311],
  [-21706,-12280,975,648,-362,-83,-66,240,566,-16121,2499,808,-1332,1684,2802,1848,-166,1303],
  [-23367,-9236,-1225,551,-281,-85,76,218,573,-13184,1109,-1338,-1659,1402,2791,1989,-159,1307],
  [-24233,-8338,-3494,438,-225,-66,194,208,581,-11638,-307,-3172,-1971,1132,2774,2125,-175,1319],
  [-24407,-9280,-5271,285,-209,-37,291,212,587,-11721,-1340,-4606,-2258,857,2750,2247,-215,1323],
  [-23938,-11788,-6047,76,-229,-11,378,227,588,-13418,-1893,-5723,-2510,573,2715,2344,-279,1307],
  [-22800,-16742,-5579,-185,-263,5,462,241,580,-16472,-2199,-6689,-2715,291,2672,2413,-358,1260],
  [-20908,-24344,-4007,-478,-284,12,550,240,564,-20417,-2633,-7629,-2867,36,2621,2460,-443,1179],
  [-18166,-31749,-1785,-768,-265,17,639,212,542,-24654,-3448,-8527,-2958,-162,2574,2497,-520,1074],
  [-14524,-35209,510,-1014,-189,28,719,153,522,-28536,-4579,-9224,-2987,-273,2542,2527,-577,959]
 ]
}
// Same source, directed for a more deliberate runway walk. The knees,
// hip trajectory and toe-off are fitted again for this foot placement.
const runwayBoot={
 distance:136,
 plant:0.551,
 lane:1.96,
 widen:6.2,
 turn:0.061,
 unload:0.161,
 strike:31.685167,
 preload:0.407256,
 peak:0.634682,
 roll:0.830971,
 release:0.844623,
 landing:0.871781,
 toe:0.976964,
 heel:0.172,
 settle:0.090341,
 arc:[0.400627,1.665322,0.038138,-0.087863,0.275367],
 air:[8.636369,-2.235239,3.829392,1.428819,-2.208741],
 rock:[-0.332894,-0.023565],
 controls:[
  [-10718,-54074,3640,-2371,229,-175,1232,130,385,-47877,-10409,-20559,-3171,-747,2177,1690,-1629,673],
  [-618,-52801,2748,-2344,533,-119,1268,-9,379,-49785,-10864,-20395,-3089,-657,2301,1711,-1424,582],
  [9778,-52299,1785,-2188,820,-94,1234,-137,383,-49348,-10168,-19509,-2957,-440,2476,1692,-1169,501],
  [19505,-49113,1409,-1930,1053,-115,1126,-239,394,-46633,-8418,-18066,-2761,-118,2695,1632,-880,437],
  [27723,-40622,1686,-1607,1201,-177,952,-306,410,-42053,-6107,-16261,-2489,281,2931,1542,-577,398],
  [33906,-30227,2074,-1256,1255,-257,730,-342,427,-36305,-3852,-14216,-2135,730,3147,1436,-282,389],
  [37933,-22533,1799,-903,1223,-328,482,-355,442,-30266,-2082,-11931,-1701,1215,3305,1326,-17,410],
  [40053,-17928,391,-560,1130,-369,234,-361,455,-24853,-855,-9336,-1207,1734,3383,1216,199,455],
  [40740,-15055,-1944,-221,1009,-373,2,-371,465,-20891,80,-6402,-681,2291,3386,1096,354,517],
  [40488,-14375,-4350,127,887,-354,-205,-391,472,-18984,1042,-3241,-165,2886,3333,954,445,583],
  [39614,-16419,-5747,497,780,-332,-388,-420,474,-19421,2147,-131,300,3503,3253,780,474,648],
  [38146,-20389,-5410,891,686,-318,-554,-445,471,-22136,3184,2572,677,4105,3166,576,446,711],
  [35821,-26672,-3382,1298,588,-315,-711,-452,460,-26716,3715,4579,940,4636,3079,365,372,776],
  [32204,-36511,-472,1688,462,-309,-865,-427,442,-32463,3353,5798,1078,5029,2992,180,260,852],
  [26881,-47401,2163,2022,286,-286,-1013,-363,421,-38503,2038,6367,1095,5221,2903,54,118,943],
  [19661,-53730,3610,2260,53,-239,-1141,-260,400,-43916,148,6568,1007,5173,2806,10,-47,1047],
  [10718,-54074,3640,2371,-229,-175,-1232,-130,385,-47877,-1647,6660,832,4879,2702,48,-231,1153],
  [618,-52801,2748,2344,-533,-119,-1268,9,379,-49785,-2711,6727,592,4373,2594,146,-429,1247],
  [-9778,-52299,1785,2188,-820,-94,-1234,137,383,-49348,-2772,6623,304,3725,2487,273,-634,1314],
  [-19505,-49113,1409,1930,-1053,-115,-1126,239,394,-46633,-2066,6046,-21,3023,2386,397,-841,1347],
  [-27723,-40622,1686,1607,-1201,-177,-952,306,410,-42053,-1213,4710,-376,2353,2297,502,-1041,1348],
  [-33906,-30227,2074,1256,-1255,-257,-730,342,427,-36305,-885,2512,-755,1784,2223,586,-1227,1326],
  [-37933,-22533,1799,903,-1223,-328,-482,355,442,-30266,-1450,-388,-1150,1346,2162,662,-1394,1292],
  [-40053,-17928,391,560,-1130,-369,-234,361,455,-24853,-2793,-3621,-1550,1036,2114,746,-1538,1255],
  [-40740,-15055,-1944,221,-1009,-373,-2,371,465,-20891,-4410,-6769,-1939,817,2077,847,-1659,1222],
  [-40488,-14375,-4350,-127,-887,-354,205,391,472,-18984,-5710,-9534,-2297,639,2050,967,-1757,1188],
  [-39614,-16419,-5747,-497,-780,-332,388,420,474,-19421,-6353,-11836,-2607,453,2032,1098,-1834,1149],
  [-38146,-20389,-5410,-891,-686,-318,554,445,471,-22136,-6438,-13785,-2855,230,2022,1228,-1889,1098],
  [-35821,-26672,-3382,-1298,-588,-315,711,452,460,-26716,-6409,-15558,-3035,-30,2020,1350,-1919,1033],
  [-32204,-36511,-472,-1688,-462,-309,865,427,442,-32463,-6772,-17252,-3149,-302,2029,1460,-1916,954],
  [-26881,-47401,2163,-2022,-286,-286,1013,363,421,-38503,-7761,-18796,-3204,-542,2052,1556,-1872,864],
  [-19661,-53730,3610,-2260,-53,-239,1141,260,400,-43916,-9163,-19979,-3209,-703,2097,1635,-1778,769]
 ]
}
const runwayEva={
 distance:108,
 plant:0.571,
 lane:5.36,
 widen:4.08,
 turn:0.092,
 unload:0.16,
 strike:24.366514,
 preload:0.401989,
 peak:0.64504,
 roll:0.675206,
 release:0.840742,
 landing:0.875997,
 toe:0.980946,
 heel:0.083198,
 settle:0.106105,
 arc:[0.527869,1.450899,-0.20745,-0.084245,0.142986],
 air:[5.790282,-2.216061,2.848458,-0.039268,-0.633741],
 rock:[-0.322416,0.23971],
 controls:[
  [-9605,-34096,2539,-1498,-1,-91,963,93,446,-31332,-7359,-14760,-2902,-375,2586,2433,-1119,847],
  [-3541,-32760,4035,-1571,188,-71,996,-30,445,-32820,-7608,-14560,-2813,-263,2670,2448,-1008,741],
  [2775,-32412,4866,-1529,384,-62,973,-152,449,-32844,-6995,-13695,-2675,-67,2807,2423,-859,657],
  [8803,-31493,5134,-1399,557,-72,889,-253,456,-31398,-5547,-12331,-2494,189,2989,2348,-685,598],
  [14074,-28371,4921,-1223,679,-105,751,-323,464,-28704,-3639,-10719,-2273,482,3191,2228,-500,561],
  [18291,-23611,4208,-1040,735,-151,577,-358,470,-25171,-1793,-9064,-2015,790,3374,2078,-318,546],
  [21370,-18640,2904,-876,728,-195,384,-364,475,-21337,-408,-7432,-1725,1108,3503,1917,-155,548],
  [23415,-14343,980,-738,672,-221,193,-353,479,-17785,426,-5743,-1409,1437,3559,1761,-18,565],
  [24646,-11454,-1394,-610,591,-223,16,-338,483,-15058,924,-3856,-1076,1786,3547,1610,85,594],
  [25281,-10514,-3804,-464,511,-204,-140,-331,487,-13569,1427,-1693,-741,2161,3489,1456,154,629],
  [25446,-11209,-5685,-270,448,-175,-277,-333,491,-13546,2140,669,-420,2559,3412,1289,188,667],
  [25113,-13302,-6523,-10,407,-148,-404,-341,491,-14991,2977,2997,-133,2961,3332,1104,190,707],
  [24113,-17735,-6067,311,377,-132,-529,-344,487,-17686,3590,4993,102,3335,3258,914,163,751],
  [22203,-24766,-4439,668,338,-126,-653,-327,478,-21219,3576,6429,270,3636,3190,744,110,804],
  [19167,-31641,-2085,1016,271,-121,-775,-281,466,-25053,2749,7242,360,3824,3125,627,35,870],
  [14926,-34769,409,1307,159,-109,-884,-201,454,-28604,1294,7540,368,3868,3062,583,-58,950],
  [9605,-34096,2539,1498,1,-91,-963,-93,446,-31332,-277,7517,298,3759,3001,619,-165,1037],
  [3541,-32760,4035,1571,-188,-71,-996,30,445,-32820,-1373,7321,157,3509,2943,720,-278,1122],
  [-2775,-32412,4866,1529,-384,-62,-973,152,449,-32844,-1625,6965,-41,3154,2890,860,-391,1193],
  [-8803,-31493,5134,1399,-557,-72,-889,253,456,-31398,-1089,6315,-284,2743,2842,1010,-498,1240],
  [-14074,-28371,4921,1223,-679,-105,-751,323,464,-28704,-215,5186,-558,2323,2801,1155,-595,1264],
  [-18291,-23611,4208,1040,-735,-151,-577,358,470,-25171,385,3469,-852,1933,2766,1292,-679,1272],
  [-21370,-18640,2904,876,-728,-195,-384,364,475,-21337,257,1224,-1156,1594,2736,1426,-752,1276],
  [-23415,-14343,980,738,-672,-221,-193,353,479,-17785,-671,-1315,-1461,1305,2710,1566,-818,1286],
  [-24646,-11454,-1394,610,-591,-223,-16,338,483,-15058,-2080,-3832,-1760,1053,2688,1715,-882,1305],
  [-25281,-10514,-3804,464,-511,-204,140,331,487,-13569,-3460,-6068,-2044,816,2667,1865,-948,1329],
  [-25446,-11209,-5685,270,-448,-175,277,333,491,-13546,-4402,-7919,-2304,577,2646,2003,-1018,1343],
  [-25113,-13302,-6523,10,-407,-148,404,341,491,-14991,-4815,-9452,-2530,329,2622,2119,-1087,1333],
  [-24113,-17735,-6067,-311,-377,-132,529,344,487,-17686,-4935,-10816,-2712,83,2595,2209,-1150,1287],
  [-22203,-24766,-4439,-668,-338,-126,653,327,478,-21219,-5146,-12122,-2844,-137,2569,2279,-1194,1204],
  [-19167,-31641,-2085,-1016,-271,-121,775,281,466,-25053,-5708,-13341,-2920,-304,2550,2339,-1210,1093],
  [-14926,-34769,409,-1307,-159,-109,884,201,454,-28604,-6566,-14299,-2939,-388,2551,2392,-1187,969]
 ]
}
function stridePose(last,cycle){
 const table=last.controls,n=table.length,p=(cycle%1)*n
 const i=Math.floor(p),u=p-i,v=1-u
 const a=table[(i+n-1)%n],b=table[i],c=table[(i+1)%n],d=table[(i+2)%n]
 const w0=v*v*v,w1=4-3*u*u*(2-u),w2=4-3*v*v*(2-v),w3=u*u*u
 const [x,y,z,yaw,roll,tilt,chest,bank,lean,rise,lift,forward,upper,lower,side,fore,hand,turn]=
   b.map((x,k)=>(a[k]*w0+x*w1+c[k]*w2+d[k]*w3)/60000)
 return {x,y,z,yaw,roll,tilt,chest,bank,lean,rise,lift,forward,upper,lower,side,fore,hand,turn}
}
// Shape the flight between fixed points on the moving deck. The
// displacement and lift corrections have zero slope at both contacts.
function strideArc(coeff,t){
 const x=2*t-1,q=x*x
 return coeff[0]+coeff[1]*x+coeff[2]*(2*q-1)+coeff[3]*x*(4*q-3)+coeff[4]*(8*q*q-8*q+1)
}
function rollIn(a,b,t){
 const u=min(1,max(0,(t-a)/(b-a)))
 return u**3*(10-15*u+6*u*u)
}

// Compliant tissue under a fitted garment. Each pair of anchors follows
// one underlying frame. Solve the lag relative to that frame, in cm.
// The EVA shell attenuates the same response through its restraint layer.
export function garmentResponse(){
 const nodes=[[1,-5.12,130.52,13.97],[1,5.12,130.52,13.97],
              [0,-7.71,93.12,-11.33],[0,7.71,93.12,-11.33],
              [50,-8.34,74.06,5.81],[51,8.34,74.06,5.81]]
 const fps=72,windows=52,parameters=[[3.43,.653,.73,.475],[3.86,.663,.712,.436],[5.46,.694,.398,.247]]
 const kernel=parameters.map(([hz,damping,mass])=>{
   const w=hz*2*PI,wd=w*sqrt(1-damping*damping)
   return Array.from({length:windows},(_,j)=>{
     const t=(j+.5)/fps
     return -mass*fps*exp(-w*damping*t)*sin(wd*t)/wd
   })
 })
 // A finite impulse response to the second difference of each anchor
 // gives the same displacement when seeking, looping or changing speed.
 // Lazy samples avoid building a whole motion clip on the first frame.
 const cache=new Map()
 function clip(mode,eva,walk='runway'){
   // Never sample acceleration across two different walks.
   const key=mode*2+Number(eva)+(mode===6?(walk==='original'?20:walk==='soma'?40:walk==='runway'?60:0):0)
   if(cache.has(key))return cache.get(key)
   const length=(mode===5?16:8)*fps
   const samples=Array(length),history=Array(length)
   function sample(index){
     const i=(index+length)%length
     if(samples[i])return samples[i]
     const B=rig(i/fps,mode,null,{anchors:true},eva,null,walk)
     const locations=nodes.map(([id,x,y,z])=>point(B[id],[x,y,z]))
     return samples[i]={locations,frame:[B[0],B[1],B[50],B[51]]}
   }
   function response(index){
     const i=(index+length)%length
     if(history[i])return history[i]
     let a=sample(i+1),b=sample(i)
     const total=new Float32Array(18)
     for(let j=0;j<windows;j++){
       const c=sample(i-j-1)
       for(let n=0;n<6;n++){
         const x=a.locations[n],y=b.locations[n],z=c.locations[n]
         const g=kernel[n>>1][j]
         for(let k=0;k<3;k++)total[3*n+k]+=g*(x[k]+z[k]-2*y[k])
       }
       a=b;b=c
     }
     return history[i]=total
   }
   const result={response,sample}
   cache.set(key,result)
   return result
 }
 const out=new Float32Array(6*4)
 const last=new Float32Array(18),drag=new Float32Array(18),lag=new Float32Array(18),velocity=new Float32Array(18)
 let lastKey=-1,lastTime=0,mixIn=0
 return (bones,mode,time,eva,breathing,dt,interaction,presence,walk)=>{
   const {response,sample}=clip(mode,eva,walk)
   const key=response
   const s=time*fps,i=Math.floor(s),u=s-i
   const previous=response(i),next=response(i+1)
   // The live breath and weight shift continue across the idle loop.
   // Track their difference from the cached clip on every frame. If
   // this only starts when a pointer enters, the accumulated difference
   // creates an impulse in the fabric when just the eyes move.
   const live=mode===0&&presence&&(presence.weight??1)>0
   const elapsed=abs(time-lastTime)
   const reset=key!==lastKey||(elapsed>.173&&!(live&&abs(elapsed-8)<.173))
   const t=reset?1/60:min(.058,max(.003,dt))
   const active=live||interaction&&mode!==4&&Object.values(interaction).some(v=>abs(v)>.0001)
   mixIn=active?1:max(0,mixIn-t*6)
   // User-driven displacements are independent of the playhead. Even
   // on pause, a quick drag causes a finite settling response.
   for(let j=0;j<nodes.length;j++){
     const [id,x,y,z]=nodes[j],b=id*16
     const [hz,damping,mass,limit]=parameters[j>>1]
     const w=hz*(2*PI),decay=w*damping,wd=sqrt(w*w-decay*decay)
     const e=exp(-t*decay),c=e*cos(wd*t),d=e*sin(wd*t)/wd
     for(let a=0;a<3;a++){
       let displacement=0
       if(mixIn>0){
         const reference=mix(sample(i).locations[j][a],sample(i+1).locations[j][a],u)
         displacement=(bones[b+12+a]+x*bones[b+a]+y*bones[b+4+a]+z*bones[b+8+a]-reference)*mixIn
       }
       const n=3*j+a
       if(reset){last[n]=displacement;lag[n]=0;velocity[n]=0;drag[n]=0}
       const speed=(displacement-last[n])/t
       const v=velocity[n]-mass*min(42,max(-42,speed-drag[n]))
       const q=lag[n]
       lag[n]=(c+decay*d)*q+d*v
       velocity[n]=(c-decay*d)*v-w*w*d*q
       last[n]=displacement
       drag[n]=speed
     }
     // Work in the torso or femur's coordinates before skinning. The
     // free-flight camera roll must never add fictitious acceleration.
     const fi=id<2?id:id-48
     const f0=sample(i).frame[fi],f1=sample(i+1).frame[fi]
     for(let a=0;a<3;a++){
       let v=0
       for(let k=0;k<3;k++){
         const n=3*j+k
         v+=mix(f0[4*a+k],f1[4*a+k],u)*(mix(previous[n],next[n],u)+lag[n])
       }
       const bias=j<2?[.81,1.,.76][a]:j<4?[.77,.875,.89][a]:[.68,.36,1.][a]
       out[4*j+a]=(eva?.281:1)*limit*Math.tanh(v/limit)*bias
     }
   }
   out[3]=mode===7?0:breathing
   out[7]=mode===6?1.:0.
   for(let j=0;j<2;j++){
     const thigh=(50+j)*16,shin=thigh+32,ankle=(61+j)*16
     const cosine=(a,b)=>bones[a+4]*bones[b+4]+bones[a+5]*bones[b+5]+bones[a+6]*bones[b+6]
     // Mechanical tension over the extensor and the calf under load.
     out[11+4*j]=smooth(.927,.994,cosine(thigh,shin))
     const phase=time*.75+.5*(1-j)
     const f=phase-Math.floor(phase)
     out[19+4*j]=mode===6?smooth(.28,.5,f)*smooth(.697,.55,f):.6*(1.-smooth(.911,1,cosine(shin,ankle)))
   }
   lastKey=key;lastTime=time
   return out
 }
}

export const idleSpan=40
// Live idle uses an unwrapped playback clock. Each event can be sampled
// directly, so pausing, orbiting and high resolution stills agree. The
// eight-second timeline remains the timebase for studies and other clips.
const glances=[
 // Start, return, horizontal and vertical gaze offsets. Positive Y is down.
 [4.16,5.237,-7.7,2.14],[8.73,9.186,1.55,4.48],
 [12.94,14.429,8.61,-1.36],[18.76,19.477,-4.93,4.12],
 [21.84,22.195,-3.18,.37],[25.735,26.967,7.35,3.49],
 [31.26,32.041,-6.14,-1.81],[35.44,36.733,-2.67,5.29]
]
const lidBeats=[
 // Time of contact, closing time, return time and depth.
 [2.791,.081,.217,1],[5.217,.075,.181,1],[8.746,.087,.196,1],
 [13.041,.074,.187,1],[16.824,.09,.246,1],[17.192,.067,.161,.66],
 [21.711,.083,.193,1],[26.105,.072,.224,1],[29.762,.08,.212,1],
 [31.218,.087,.188,1],[36.609,.081,.221,1]
]
// Facial accents are sampled from the same time as the gesture. Nothing
// here integrates over frames, so a scrub lands on the same performance.
// Each row marks onset, arrival, release and rest in seconds. A positive
// bias favours the side at positive head X. Gaze Y points down.
function facialAccents(mode,t,viewer){
 let brow=0,asym=0,furrow=0,smile=0,cheek=0,jaw=0,squeeze=0,upper=0,lower=0,x=0,y=0
 const beat=(a,b,c,d)=>smooth(a,b,t)*smooth(d,c,t)
 function glance(a,b,c,d,dx,dy){
   const w=beat(a,b,c,d)
   x+=dx*w;y+=dy*w
 }
 function raise(a,b,c,d,lift,bias){
   brow+=lift*beat(a,b,c,d)
   // One brow gets there first. Release it before the whole arch falls.
   asym+=bias*beat(a-.032,b-.041,c-.028,d-.098)
   upper-=.077*lift*beat(a+.031,b+.029,c,d-.051)
 }
 function focus(a,b,c,d,effort,bias){
   const set=beat(a,b,c,d)
   const narrow=beat(a+.069,b+.088,c+.031,d+.084)
   brow-=.17*effort*set
   furrow+=.295*effort*set
   asym+=bias*beat(a,b-.039,c-.096,d-.167)
   upper+=.027*effort*narrow
   lower+=.036*effort*narrow
   squeeze+=.193*effort*narrow
 }
 function warm(a,b,c,d,lift,bias){
   // The corner leads a closed smile. Let the cheek cushion and lower
   // lid hold it for a moment after the mouth has started to relax.
   cheek+=lift*beat(a+.082,b+.115,c+.107,d+.173)
   smile+=lift*beat(a,b,c,d)
   asym+=bias*beat(a-.074,b-.092,c-.101,d-.267)
 }
 if(viewer){
   // First greeting. Leave space for the nod and the existing smile.
   jaw+=.033*beat(.086,.314,.372,.728)
   raise(.294,.48,.573,.951,.089,.147)
   squeeze+=.079*beat(2.271,2.674,2.917,3.539)
   // A sound off to the side. The eyes check twice, then back to us.
   focus(4.181,4.54,4.901,5.364,.79,-.234)
   glance(4.616,4.682,5.13,5.201,-1.86,-1.22)
   jaw+=.057*beat(4.407,4.853,5.046,5.52)
   raise(5.351,5.568,5.635,6.108,.293,.209)
   warm(5.686,6.218,6.414,7.371,.176,.244)
   // A dropped gaze, then a private joke that almost gets away.
   focus(8.583,8.889,9.128,9.512,.46,.135)
   raise(9.234,9.419,9.612,10.198,.207,-.157)
   warm(10.144,10.448,10.51,11.063,.081,-.064)
   jaw+=.067*beat(11.423,11.961,12.11,12.698)
   // Look up, check a detail, find the viewer again.
   raise(12.851,13.116,13.197,13.661,.214,.204)
   focus(13.247,13.642,14.157,14.613,.706,.117)
   glance(13.619,13.69,14.31,14.408,-1.71,-1.26)
   warm(14.513,14.938,15.176,16.247,.148,-.181)
   lower+=.031*beat(16.613,16.854,17.277,17.687)
   jaw+=.044*beat(16.815,17.312,17.493,18.09)
   // She tries to hold it in. The cheek lingers through the laugh.
   focus(18.773,19.117,19.298,19.698,.607,-.211)
   raise(19.494,19.714,19.831,20.167,.244,.183)
   squeeze+=.177*beat(20.095,20.432,20.692,21.45)
   jaw+=.052*beat(20.234,20.433,20.517,20.944)
   raise(21.917,22.116,22.224,22.7,.153,-.286)
   warm(22.249,22.733,22.829,23.716,.119,-.095)
   // Listen for the answer. A smaller refixation under the brow.
   jaw+=.076*beat(24.602,25.219,25.327,25.893)
   focus(25.816,26.268,26.711,27.274,.891,.163)
   glance(26.341,26.394,26.846,26.949,1.97,1.34)
   raise(27.121,27.42,27.608,28.305,.19,-.194)
   warm(28.567,28.893,29.287,30.056,.067,-.126)
   // An oblique question, a moment's amusement, then a quieter return.
   focus(31.307,31.621,31.831,32.23,.674,-.145)
   raise(32.134,32.369,32.748,33.398,.233,.319)
   warm(32.588,33.121,33.38,34.587,.206,.219)
   jaw+=.046*beat(33.574,33.928,34.094,34.582)
   focus(35.493,35.888,36.216,36.824,.748,.238)
   jaw+=.074*beat(36.281,36.794,37.014,37.449)
   raise(36.782,37.093,37.138,37.727,.145,-.219)
   warm(37.247,37.716,38.257,39.483,.116,-.174)

   // An actual return takes precedence over these private reactions.
   // Keep the gaze on the person and let one corner acknowledge them.
   const cue=viewer.noticed
   if(cue!=null&&cue<3.12){
     t=cue
     const room=1-beat(.045,.243,2.284,3.12)
     brow*=room;asym*=room;furrow*=room;jaw*=room
     squeeze*=room;upper*=room;lower*=room;x*=room;y*=room
     // If the corners were already up, pass that smile directly to
     // the greeting. A quick return to rest here looks like a flinch.
     const carry=1-beat(.317,1.035,2.284,3.12)
     smile*=carry;cheek*=carry
     const side=viewer.returnSide||1
     asym+=side*(.283*beat(.102,.252,.344,.767)+.176*beat(.641,.976,1.201,1.881))
     glance(.078,.173,.413,.473,side*1.322,.691)
     jaw+=.05*beat(.154,.379,.462,.803)
     squeeze+=.119*beat(.782,1.234,1.36,2.211)
     lower+=.022*beat(.741,1.043,1.179,2.368)
   }
   // A small stimulus can overlap a recognition. No second smile or
   // glance when the gaze is already committed to a return.
   if(viewer.hairCue){
     const {kind,side,age}=viewer.hairCue
     t=age
     const free=cue==null?1:smooth(1.34,2.23,cue)
     if(kind==='gust'){
       const wince=beat(.058,.215,.272,.706)
       upper+=.036*wince
       lower+=.021*beat(.093,.248,.302,.777)
       squeeze+=.142*wince
       brow-=.111*wince
       asym+=side*.12*beat(.103,.277,.356,.818)
       raise(.401,.683,.774,1.239,.095*free,-.127*side*free)
       glance(.37,.447,.6,.713,side*1.44*free,.33*free)
     }else{
       const tuck=kind==='tuck'
       const set=beat(.029,.191,.241,.634)
       upper+=.034*set;lower+=.017*set;squeeze+=.102*set
       asym-=side*.145*set
       if(tuck)warm(.268,.662,.778,1.512,.109*free,.131*side*free)
       else raise(.234,.508,.614,1.028,.127*free,.137*side*free)
     }
   }
 }else if(mode===0){
   // The short Idle take is also used by the turn in the film.
   raise(.243,.461,.529,.983,.245,.192)
   jaw+=.059*beat(.443,.738,.884,1.339)
   raise(1.903,2.112,2.179,2.691,.128,.239)
   squeeze+=.123*beat(3.016,3.477,3.692,4.334)
   focus(4.54,4.926,5.183,5.576,.61,-.157)
   jaw+=.067*beat(5.292,5.75,5.917,6.312)
   warm(6.407,6.824,6.961,7.641,.101,-.167)
 }else if(mode===1){
   // Lookout. Search beyond the first turn, re-check the other side.
   raise(.339,.516,.687,1.136,.242,.246)
   glance(1.764,1.84,2.225,2.43,2.29,-1.418)
   focus(1.617,2.016,2.683,3.21,1.048,.209)
   jaw+=.073*beat(2.738,3.157,3.362,3.714)
   smile-=.099*beat(2.933,3.183,3.464,4.127)
   raise(3.943,4.217,4.294,4.826,.279,-.312)
   focus(4.939,5.163,5.472,5.809,.592,-.115)
   warm(6.183,6.576,6.771,7.627,.126,.221)
 }else if(mode===2){
   // Salute. Pick out the recipient before lifting the hand. A more
   // formal hold, then a small answer across the dip of the chin.
   glance(.218,.311,1.154,1.517,3.66,-2.043)
   raise(.274,.491,.602,1.046,.327,.181)
   focus(1.196,1.647,2.193,2.796,.796,-.191)
   smile-=.083*beat(1.403,1.788,2.191,2.69)
   glance(2.475,2.535,3.44,3.733,-1.549,-.628)
   raise(3.053,3.287,3.378,3.704,.158,.274)
   warm(3.406,3.839,3.914,4.69,.103,.111)
   jaw+=.078*beat(4.584,5.163,5.224,5.726)
   glance(5.202,5.281,5.94,6.153,-3.11,.528)
   warm(6.297,6.653,6.718,7.496,.117,-.226)
 }else if(mode===3){
   // Orrery. The eye tracks two different points on the instrument.
   glance(.412,.511,1.147,1.734,3.83,3.487)
   focus(.956,1.413,1.857,2.322,.738,.219)
   raise(2.246,2.474,2.649,3.189,.184,-.286)
   squeeze+=.187*beat(2.863,3.384,3.662,4.312)
   smile-=.078*beat(3.297,3.587,3.761,4.186)
   focus(4.528,4.834,5.241,5.757,.711,-.187)
   raise(6.216,6.442,6.512,6.937,.211,.187)
   warm(6.532,6.901,7.094,7.734,.094,.097)
 }else if(mode===4){
   // Zero G. Brace, concentrate through the tuck, let go on the way out.
   glance(.41,.481,1.537,2.025,2.54,-1.137)
   jaw+=.09*beat(.572,1.022,1.211,1.638)
   upper+=.081*beat(.364,.901,1.59,2.334)
   lower+=.021*beat(.502,.977,1.704,2.483)
   raise(.907,1.234,1.349,1.794,.195,.249)
   glance(1.781,1.871,3.036,3.535,-1.822,3.73)
   focus(1.811,2.46,3.081,3.709,1.191,-.173)
   smile-=.124*beat(1.728,2.41,3.05,3.702)
   focus(4.016,4.267,4.549,4.991,.654,.192)
   glance(4.736,4.821,5.83,6.264,3.01,-2.154)
   jaw+=.103*beat(4.92,5.493,5.79,6.527)
   warm(5.619,6.231,6.665,7.717,.233,.226)
 }else if(mode===5){
   // Contact already has a scored surprise, breath and full smile.
   // Let the first thought register, then allow the surprise to subside.
   raise(.361,.558,.617,.989,.167,-.182)
   focus(1.524,1.913,2.047,2.666,.547,.118)
   glance(2.986,3.052,3.583,3.716,-1.844,1.191)
   raise(3.137,3.425,3.603,4.314,.204,-.242)
   focus(5.316,5.771,6.107,6.621,.978,-.157)
   brow-=.192*beat(5.243,5.677,5.864,6.754)
   glance(5.43,5.508,6.289,6.574,1.638,1.367)
   upper+=.058*beat(5.194,5.787,6.174,6.819)
   raise(7.376,7.582,7.637,7.941,.094,-.163)
   lower+=.031*beat(13.124,13.507,13.631,14.396)
   warm(13.797,14.198,14.336,15.477,.091,.182)
 }else if(mode===6){
   // Stride. A distant mark, a look down at the deck, then eyes up.
   glance(.356,.438,1.71,1.926,3.17,-1.616)
   raise(.457,.634,.803,1.364,.241,-.196)
   focus(1.288,1.773,2.427,2.943,.809,.202)
   glance(2.637,2.726,3.324,3.461,-2.34,3.619)
   jaw+=.089*beat(2.602,3.107,3.272,3.812)
   raise(3.548,3.797,4.018,4.603,.229,.228)
   glance(4.413,4.491,5.722,5.893,-3.627,-1.893)
   warm(4.737,5.286,5.426,6.574,.164,-.261)
   focus(6.436,6.883,6.951,7.648,.624,.109)
 }else if(mode===8){
   // Hair tuck. A momentary pinch as the fingers pass the temple.
   raise(.295,.513,.591,1.146,.184,-.266)
   jaw+=.061*beat(.971,1.437,1.547,1.986)
   focus(2.014,2.426,2.929,3.493,1.09,-.293)
   smile-=.086*beat(2.144,2.567,2.801,3.342)
   glance(2.801,2.865,3.183,3.531,2.274,-1.616)
   raise(3.374,3.621,3.682,4.172,.229,.157)
   warm(4.021,4.419,4.616,5.144,.077,.246)
   jaw+=.086*beat(4.775,5.134,5.237,5.67)
   focus(5.749,6.087,6.278,6.744,.489,.171)
   warm(6.533,6.918,6.993,7.711,.109,-.179)
 }else if(mode===9){
   // Cuff. The two-note signal, a closer read, then confirmation.
   raise(.156,.371,.431,.896,.349,.287)
   jaw+=.071*beat(.296,.556,.666,1.067)
   focus(1.477,1.947,2.475,2.982,.851,-.178)
   raise(3.073,3.312,3.421,3.891,.364,-.409)
   warm(3.164,3.51,3.603,4.134,.171,-.072)
   raise(4.201,4.395,4.523,4.896,.162,-.234)
   warm(5.368,5.732,5.841,6.459,.065,-.188)
   jaw+=.046*beat(6.409,6.877,6.962,7.472)
 }
 squeeze+=.817*cheek
 lower+=.139*cheek
 upper+=.067*cheek
 return {brow,asym,furrow,smile,jaw,squeeze,upper,lower,x,y}
}
function idlePerformance(clock,control,eva){
 const t=clock%idleSpan
 const beat=(x,a,b,c,d)=>smooth(a,b,x)*smooth(d,c,x)
 const cue=control.noticed??Infinity
 const returnLook=beat(cue,.068,.194,2.305,3.028)
 const turnBack=beat(cue,.142,.577,2.384,3.291)
 const phrase=(a,b,c,d)=>beat(t,a,b,c,d)
 const welcome=phrase(.397,1.457,1.989,3.672)
 const half=phrase(9.408,10.085,10.433,11.792)
 const laugh=phrase(19.583,20.235,20.69,21.767)
 const listen=phrase(27.317,28.428,29.622,31.071)
 const reply=beat(cue,.317,1.035,1.392,2.639)
 const held=welcome+.49*half+.92*laugh+.57*listen
 // A recent return to the viewer can lift a smile already in progress.
 // The brow greets first, one corner catches and the lids relax last.
 const warmth=held+(1-held)*.873*reply
 const hello=phrase(.217,.551,.666,1.32)+.686*phrase(14.433,14.79,15.1,15.823)
 const greeting=beat(cue,.116,.391,.469,.914)
 const recognition=hello+(1-hello)*greeting
 // Keep the underlying breath and head motion when the camera comes
 // back during a scheduled greeting. The brow only needs one lift.
 const raised=greeting+(1-greeting)*hello*(1-returnLook)
 const side=phrase(.46,.98,1.162,1.934)-.51*phrase(1.872,2.293,2.451,3.234)
   -.89*half+.51*phrase(19.603,19.998,20.139,20.578)-.47*listen
 const nod=phrase(.842,1.223,1.262,1.941)+.681*phrase(20.047,20.39,20.438,20.864)
   +.91*phrase(28.441,28.756,28.823,29.35)
 const dip=nod+(1-nod)*.84*beat(cue,.487,.818,.879,1.373)
 // Inhale over a shorter arc and let the shoulders settle at the end
 // of the exhale. Breathing and weight shift cross the timeline seam.
 const phase=clock/4.27+.047*sin(clock*.716)+.052*sin(clock*.34)+.137
 const inhale=beat(phase-Math.floor(phase),.008,.385,.413,.973)
 const breath=(2*inhale-1)*(.74+.121*sin(.772*clock+.32))+.086*recognition-.071*dip
 const wave=.437*sin(.73*clock-.623)+.256*sin(.334*clock+.93)+.122*breath
 // Change fixation across the viewer's face in discrete steps, keeping
 // the eyes quiet between them. Longer looks lead the head by a beat.
 const step=clock/.861,slot=Math.floor(step)
 const start=.457+.269*sin(slot*2.317)
 const fraction=smooth(start,start+.061,step-slot)
 const fix=(freq,phase)=>mix(sin(slot*freq+phase),sin((slot+1)*freq+phase),fraction)
 let x=.682*fix(2.429,.016)+.093*sin(clock*1.736)
 let y=.326*fix(4.103,1.74)+.113*fix(1.713,.22)
 let turn=0,lower=0,lookAway=0
 for(const [a,b,dx,dy] of glances){
   if(t<=a||t>=b+.713)continue
   const eyes=phrase(a,a+.083,b,b+.088)*(1-returnLook)
   const head=phrase(a+.126,a+.519,b+.067,b+.713)*(1-turnBack)
   x+=eyes*dx;y+=eyes*dy
   turn+=head*dx*.0067;lower+=head*dy*.0076
   lookAway=eyes
 }
 let blink=0
 for(const [at,drop,rise,amount] of lidBeats)
   blink=max(blink,amount*closeLids(t-at,drop,rise,.017))
 // Keep one blink if wind catches her just as she blinks on her own.
 // A partial lid drop reads as a gust passing. The cheek releases later.
 const cueWind=control.hairCue
 if(cueWind?.kind==='gust'&&cueWind.age<.43){
   const hit=cueWind.age-.151
   const overlap=lidBeats.some(([at])=>abs(at-(t-hit*(cueWind.rate??1)))<.381)
   if(!overlap)blink=max(blink,.732*closeLids(hit,.077,.201,.012))
 }
 const lift=.026+.012*breath+.366*warmth+.031*phrase(1.347,1.708,1.92,2.48)
 const squeeze=.027+.158*warmth+.041*dip+.036*phrase(2.174,2.973,3.426,3.846)
 const brow=.051*sin(.961*clock+.58)+.293*raised+.117*listen-.094*dip
 const rock=.014*wave+.009*sin(1.23*clock+.36)+turn
 const pitch=.019*breath+.039*dip-.014*recognition+.011*wave+lower
 // Remove the head bias of each resting stance before tracking the
 // viewer. Small rotations start in the ribs and finish at the skull.
 const yaw=eva?.011:.132
 const lean=.056*welcome-.033*half+.028*laugh-.05*listen+.037*reply*(1-held)
 return {
   blink,breath,wave,recognition:raised,
   yaw:yaw+rock+(control.yaw||0),
   pitch:(eva?.071:-.102)+pitch+(control.pitch||0),
   roll:(eva?.013:-.031)-.021*wave-.009*breath+lean,
   smile:lift,
   open:.005+.012*inhale*(1-warmth)+.027*phrase(13.711,14.544,14.64,15.32)
       +.038*phrase(20.037,20.412,20.477,20.918),
   squeeze,brow,
   asym:.263*side+.132*raised-.153*reply*(1-held),
   furrow:.137*phrase(12.976,13.434,14.51,15.216)-.063*warmth,
   // Outside the tracking cone keep a forward focus and let the eyes
   // counter-rotate through a nod. Inside, the lens supplies that rotation.
   gazeX:x-54*rock-2.189*wave,gazeY:y-51*pitch-.531*breath-.739,
   offsetX:x,offsetY:y,attend:1-.318*lookAway
 }
}

// Two MotionBricks transitions driven by Mira's standing pose and the
// wrist instrument. Rebuild with lab9/cuff.py. Only directions and timing
// are baked. Joint lengths, floor contact and user drags remain live.
// Each row contains the upper arm, radius, palm, back of hand (xyz),
// then head nod, rib turn and weight transfer, in units of 1/10000.
const checkRaise=[
 [2141,-9763,-334,2160,-9549,2037,1654,-9691,1830,9371,2122,2771,0,0,0],
 [2278,-9726,-423,2163,-9527,2130,1777,-9657,1885,9374,2243,2656,-78,419,-403],
 [2454,-9678,-504,2174,-9476,2329,1906,-9609,1999,9354,2395,2590,-170,874,-845],
 [2638,-9627,-529,2176,-9386,2655,1969,-9550,2206,9288,2537,2681,-233,1252,-1102],
 [2822,-9576,-481,2138,-9247,3113,1957,-9462,2552,9167,2693,2923,-186,1625,-1239],
 [3002,-9525,-343,2030,-9041,3709,1858,-9322,3066,8989,2881,3265,-31,2000,-1302],
 [3184,-9469,-84,1826,-8743,4434,1641,-9103,3745,8756,3108,3657,182,2431,-1212],
 [3368,-9399,291,1513,-8317,5267,1292,-8778,4550,8453,3394,4078,452,2922,-995],
 [3554,-9305,736,1085,-7719,6178,813,-8320,5421,8044,3784,4518,795,3436,-724],
 [3736,-9183,1211,548,-6933,7097,206,-7713,6295,7495,4313,4946,1186,3945,-418],
 [3898,-9038,1694,-55,-5992,7923,-494,-6960,7103,6831,4975,5258,1578,4421,-32],
 [4026,-8875,2185,-676,-4968,8582,-1224,-6130,7759,6096,5715,5399,1963,4799,396],
 [4109,-8693,2700,-1279,-3946,9042,-1925,-5312,8221,5373,6435,5358,2364,5097,846],
 [4144,-8490,3237,-1860,-2982,9315,-2563,-4553,8510,4704,7085,5164,2795,5338,1311],
 [4136,-8273,3770,-2428,-2088,9433,-3136,-3849,8671,4106,7657,4849,3238,5522,1774],
 [4104,-8044,4271,-2987,-1249,9425,-3666,-3186,8736,3615,8133,4456,3659,5685,2283],
 [4065,-7804,4732,-3546,-443,9305,-4180,-2537,8718,3253,8509,4011,4038,5864,2875],
 [4029,-7554,5152,-4104,325,9080,-4703,-1864,8619,2979,8824,3508,4364,6018,3509],
 [3992,-7299,5537,-4652,1037,8759,-5221,-1156,8441,2801,9082,2951,4654,6139,4201],
 [3935,-7041,5900,-5181,1666,8360,-5703,-438,8192,2740,9266,2380,4931,6259,4990],
 [3842,-6779,6257,-5683,2208,7899,-6134,271,7881,2792,9374,1828,5216,6371,5822],
 [3713,-6513,6608,-6157,2674,7385,-6513,956,7515,2887,9434,1274,5507,6493,6701],
 [3554,-6244,6947,-6600,3068,6831,-6846,1598,7097,2915,9485,635,5831,6724,7539],
 [3383,-5974,7264,-7010,3380,6253,-7133,2162,6653,2799,9532,-150,6208,7081,8217],
 [3218,-5699,7554,-7385,3602,5675,-7384,2577,6222,2503,9553,-1047,6625,7569,8718],
 [3065,-5429,7813,-7713,3734,5133,-7602,2830,5842,2051,9510,-1995,7084,8170,9021],
 [2922,-5174,8039,-7979,3793,4671,-7789,2959,5525,1533,9379,-2912,7591,8813,9185],
 [2785,-4941,8233,-8174,3808,4314,-7952,3000,5265,1043,9184,-3696,8108,9405,9302],
 [2649,-4744,8393,-8297,3811,4073,-8091,2979,5061,634,8974,-4295,8609,9837,9459],
 [2513,-4593,8519,-8350,3825,3953,-8205,2909,4917,278,8772,-4746,9068,10044,9687],
 [2386,-4495,8608,-8351,3855,3922,-8287,2804,4841,-82,8572,-5117,9468,10119,9902],
 [2289,-4437,8664,-8327,3880,3950,-8330,2687,4834,-422,8395,-5399,9768,10094,10015],
 [2231,-4388,8704,-8298,3885,4006,-8350,2543,4877,-736,8265,-5573,9939,10028,10020],
 [2211,-4345,8731,-8280,3868,4059,-8365,2412,4919,-963,8192,-5654,10000,10000,10000]
]
const checkReturn=[
 [2211,-4345,8731,-8280,3868,4059,-8365,2412,4919,-963,8192,-5654,10000,10000,10000],
 [2271,-4449,8661,-8273,3928,4015,-8340,2578,4875,-664,8297,-5530,9924,9864,10030],
 [2382,-4621,8538,-8250,3983,4006,-8262,2770,4899,-320,8442,-5328,9711,9581,10033],
 [2529,-4843,8368,-8192,4013,4093,-8119,2937,5035,-23,8596,-5077,9311,9205,10120],
 [2698,-5103,8156,-8083,4019,4293,-7943,3033,5254,246,8778,-4732,8808,8781,10149],
 [2867,-5385,7910,-7904,4013,4612,-7758,3009,5535,532,9014,-4204,8280,8286,10056],
 [3025,-5675,7642,-7630,3988,5062,-7555,2856,5882,890,9288,-3431,7728,7735,9990],
 [3172,-5969,7351,-7260,3925,5616,-7315,2584,6294,1306,9524,-2470,7177,7171,10003],
 [3312,-6273,7026,-6795,3802,6239,-7013,2234,6752,1776,9649,-1435,6626,6624,10034],
 [3454,-6577,6668,-6264,3596,6880,-6656,1811,7223,2271,9639,-411,6075,6140,10033],
 [3605,-6859,6292,-5714,3292,7485,-6264,1285,7672,2687,9530,519,5539,5764,9952],
 [3758,-7107,5914,-5180,2892,8021,-5857,655,8064,2963,9374,1323,5051,5503,9748],
 [3898,-7325,5546,-4664,2420,8481,-5464,-50,8363,3087,9213,2016,4627,5332,9417],
 [4007,-7519,5198,-4164,1898,8865,-5096,-794,8560,3110,9047,2641,4287,5205,8946],
 [4075,-7700,4871,-3664,1332,9182,-4746,-1529,8664,3152,8836,3237,4010,5065,8413],
 [4104,-7870,4566,-3167,715,9431,-4406,-2238,8693,3278,8555,3813,3778,4896,7891],
 [4117,-8024,4276,-2686,31,9603,-4072,-2920,8655,3485,8206,4356,3574,4695,7447],
 [4125,-8165,3993,-2231,-713,9691,-3745,-3578,8556,3744,7805,4851,3369,4458,7091],
 [4135,-8296,3702,-1812,-1495,9689,-3418,-4229,8393,4010,7372,5297,3132,4150,6772],
 [4144,-8421,3396,-1425,-2303,9592,-3082,-4871,8171,4273,6923,5689,2865,3760,6457],
 [4148,-8543,3071,-1052,-3131,9402,-2726,-5497,7894,4499,6488,6024,2583,3268,6089],
 [4142,-8661,2730,-693,-3961,9116,-2339,-6101,7566,4717,6064,6298,2297,2683,5657],
 [4123,-8772,2383,-351,-4773,8739,-1919,-6681,7182,4962,5631,6511,2015,2057,5208],
 [4083,-8877,2037,-35,-5543,8280,-1475,-7226,6744,5223,5205,6666,1727,1463,4764],
 [4029,-8974,1696,244,-6249,7761,-1013,-7721,6262,5486,4807,6758,1411,917,4276],
 [3963,-9061,1360,482,-6870,7210,-553,-8150,5758,5760,4444,6785,1073,414,3708],
 [3885,-9138,1035,674,-7402,6651,-113,-8502,5255,6016,4136,6765,732,-28,3142],
 [3797,-9205,734,819,-7850,6104,289,-8775,4783,6257,3888,6699,411,-358,2656],
 [3704,-9262,459,925,-8222,5582,630,-8973,4369,6492,3692,6591,129,-562,2245],
 [3603,-9312,211,1011,-8526,5095,912,-9110,4026,6732,3543,6434,-103,-644,1885],
 [3487,-9360,-9,1095,-8771,4647,1140,-9207,3738,7000,3416,6218,-288,-611,1565],
 [3355,-9407,-199,1184,-8965,4241,1321,-9276,3498,7293,3300,5939,-423,-497,1271],
 [3214,-9453,-359,1283,-9117,3877,1462,-9331,3289,7616,3184,5589,-495,-328,987],
 [3073,-9496,-483,1387,-9233,3557,1575,-9379,3093,7951,3063,5181,-495,-117,711],
 [2946,-9532,-571,1489,-9318,3288,1661,-9425,2897,8265,2935,4754,-430,108,483],
 [2840,-9563,-621,1582,-9380,3067,1726,-9470,2707,8545,2808,4325,-332,316,305],
 [2755,-9588,-622,1656,-9430,2869,1762,-9511,2531,8797,2675,3887,-247,460,158],
 [2674,-9615,-581,1719,-9474,2684,1768,-9553,2363,9024,2532,3452,-189,499,43],
 [2559,-9650,-523,1797,-9509,2506,1749,-9594,2208,9186,2398,3121,-142,453,-14],
 [2410,-9692,-458,1903,-9534,2328,1732,-9627,2075,9277,2303,2929,-98,325,-38],
 [2255,-9733,-389,2040,-9546,2161,1696,-9661,1943,9334,2208,2826,-45,142,-29],
 [2141,-9763,-334,2160,-9549,2037,1654,-9691,1830,9371,2122,2771,0,0,0]
]
function wristCheck(time){
 const back=time>=3.55,keys=back?checkReturn:checkRaise
 const end=keys.length-1
 // Ease into each hold over several tracked frames. The integral
 // of a smoothstep meets the stationary hand and the recorded
 // timeline at matching position, speed and acceleration.
 const ramp=(t,span)=>{
   if(t<=-span)return 0
   if(t>=span)return t
   const u=.5+.5*t/span
   return span*u*u*u*(2-u)
 }
 const cursor=(time-(back?4.126:.903))*30
 const k=cursor<end*.5?ramp(cursor,3.5):end-ramp(end-cursor,back?3.5:1.8)
 const i=min(end-1,Math.floor(k)),f=k-i
 const a=keys[max(0,i-1)],b=keys[i],c=keys[i+1],d=keys[min(end,i+2)]
 const sample=b.map((y,j)=>{
   const left=.5*(c[j]-a[j]),right=.5*(d[j]-y),v=c[j]-y
   return (y+f*(left+f*(3*v-2*left-right+f*(left+right-2*v))))*.0001
 })
 const active=back?smooth(end,end-10,k):smooth(0,8.46,k)
 const turn=smooth(0,1,(time-1.11)/.916)*smooth(0,1,(5.006-time)/.89)
 const roll=smooth(2.453,2.926,time)*smooth(3.83,3.326,time)
 const read=smooth(1.367,1.733,time)*smooth(4.391,4.001,time)
 const head=sample[12],body=sample[13],balance=sample[14]
 const arm=unit(sample.slice(0,3)),fore=unit(sample.slice(3,6))
 const hand=unit(sample.slice(6,9)),dorsal=unit(sample.slice(9,12))
 return {active,turn,roll,read,head,body,balance,arm,fore,hand,dorsal}
}

// Rotate the pelvis or ribs about their own posed centre. The heel locks
// and cervical limits below solve against these frames on every sample.
function gestureFrame(m,g,j,pivot){
 const centre=point(m,pivot)
 const target=plus(centre,g.slice(j,j+3))
 const axes=[0,4,8].map(i=>gestureTurn(g,j+3,m.slice(i,i+3)))
 return mult(frame(...axes,target),T(scale(pivot,-1)))
}
// Individual finger intent is measured relative to the whole-hand slider.
// Small motions stay local. Larger excursions move nearby fingers.
// The two central fingers are more closely coupled than the index.
export const digitControls=['indexCurl','middleCurl','ringCurl','littleCurl','thumbCurl']
const neighbours=[
 [0,.107,.044,.012],
 [.121,0,.171,.048],
 [.053,.171,0,.181],
 [.022,.074,.209,0]
]
function flexDigits(control,home,eva){
 if(!digitControls.some(k=>abs(control(k))>.00001))return
 const requested=digitControls.map(k=>max(-.21,min(.94,home+control(k))))
 const pose=neighbours.map((weights,i)=>{
   let response=requested[i]
   for(let j=0;j<4;j++){
     const d=requested[j]-requested[i]
     response+=d*weights[j]*smooth(.129,.751,abs(d))
   }
   return response
 })
 // Only oppose across the knuckles when the first two fingers clear
 // the sweep. Earlier in the grasp the thumb can still abduct freely.
 const support=min(pose[0],pose[1])
 const lead=max(0,requested[4]-max(0,support))
 const reach=min(.94,max(.623,support+.005))
 pose.push(requested[4]-lead*(.94-reach)/max(.0001,.94-max(0,support)))
 // Ease the index around the thumb web when making a thumbs up.
 if(!eva)pose[0]-=.183*smooth(.577,.94,pose[0])*smooth(.567,.427,pose[4])
 return pose
}
// The opposed pulp meets on a shared moving tangent. Both anchors are
// measured on the uncompressed distal meshes, in centimetres. Define the
// plane only after the wrist and body have received their final transforms.
function fingerContact(bones,base,side,eva){
 const hand=bones[base+2]
 const a=point(bones[base+5],eva?[side*20.0397,65.309,5.9167]:[side*20.2469,65.2132,5.9764])
 const b=point(bones[base+16],eva?[side*20.3128,71.0131,6.6426]:[side*20.2939,70.9529,6.6838])
 const axis=eva?[-side*.314611,.937102,.151195]:[-side*.354148,.914390,.196137]
 const normal=unit(minus(point(hand,axis),hand.slice(12,15)))
 const centre=blend(a,b,.5)
 const compression=smooth(0,.106,dot(normal,minus(a,b)))
 return [...normal,dot(normal,centre),...centre,compression]
}
// A short shared look. Catch the viewer, wind up on one eyebrow,
// screw one eye shut, then let the grin escape after the eyelid opens.
// The cheek, chin, upper lip and brow must not all hit on the same frame.
export const winkDuration=5.14
function mischief(t,side){
 const beat=(a,b,c,d)=>smooth(a,b,t)*smooth(d,c,t)
 const tip=beat(.185,.865,1.167,2.341)
 const cheek=beat(.52,.821,1.182,1.733)
 const brow=beat(.044,.367,.572,1.042)
 const catchLight=beat(1.185,1.706,1.808,2.608)
 // The jaw finishes the laugh well before the cheeks come down. Let
 // one corner stay up as the chin settles, then return the expression
 // to the current idle pose.
 const laugh=beat(.846,1.476,1.643,2.86)
 const corners=.353*beat(.834,1.485,1.73,3.295)+.417*beat(.85,1.59,2.875,4.842)
 const warm=beat(1.075,1.687,2.471,4.217)
 const lean=beat(1.872,2.812,3.206,4.927)
 return {
   side,wink:closeLids(t-.766,.129,.391,.351),cheek,laugh,brow,catchLight,warm,
   yaw:side*(.074*tip-.037*catchLight-.071*lean),
   roll:side*(-.181*tip+.032*catchLight-.058*lean),
   pitch:.066*cheek-.054*catchLight+.04*beat(1.889,2.495,2.603,3.872),
   glance:side*(.77*beat(1.534,1.621,1.918,2.011)-.484*beat(2.387,2.484,2.683,2.887)),
   attend:beat(.016,.214,2.418,3.112),weight:beat(.081,.56,3.213,winkDuration),
   smile:.189*brow+.514*cheek+corners*(1-.646*cheek)
 }
}
export function rig(time,mode,interaction,expression={},eva=false,presence,walk='runway'){
 const pose=interaction?.value||{},part=k=>pose[k]||0
 const line=forefoot[+eva],sole=[0,0,line[0],line[1]]
 const pressing=[false,false]
 let bones=Array(64).fill(ID)
 const t=time, beat=(a,b,c,d)=>smooth(a,b,t)*smooth(d,c,t),pulse=(c,w)=>exp(-(((t-c)/w)**2))
 const act=mode===5?performanceAt(t):null
 const check=mode===9?wristCheck(t):null
 const live=mode===0&&presence?max(0,min(1,presence.weight??1)):0
 const idle=live?idlePerformance(presence.clock??time,presence,eva):null
 const prank=mode===0&&expression.winkTime!=null?mischief(expression.winkTime,expression.winkSide||1):null
 // A live tuck borrows the recorded arm trajectory. Her breathing,
 // stance, weight shift and planted heels stay on the longer idle clock.
 const grooming=mode===0&&expression.brushTime!=null
 const brushAt=grooming?expression.brushTime:t
 const brushBeat=(a,b,c,d)=>smooth(a,b,brushAt)*smooth(d,c,brushAt)
 const reachEar=grooming?brushBeat(.023,1.44,4.86,7.96):0
 let gesture=expression.blocking?null:gestureAt(mode,time,eva,live,(presence?.clock??time)%idleSpan)
 if(reachEar&&!expression.blocking){
   const track=gestureAt(8,brushAt,eva)
   if(track||gesture){
     const out=gesture??new Float64Array(track.length)
     for(let i=0;i<out.length;i++)out[i]=mix(out[i],track?.[i]??0,reachEar)
     gesture=out
   }
 }
 const layer=(key,base)=>!live?base:live===1?idle[key]:mix(base,idle[key],live)
 const breath=layer("breath",act?act.breath:sin(t*PI/2)),wave=layer("wave",sin(t*PI/4))
 const look=beat(.5,1.56,3.21,4.61),back=beat(4.68,5.49,6.38,7.87)
 const scanning=mode==1?1:0,salute=mode==2?beat(.48,1.92,4.23,5.96):0,show=mode==3?beat(.29,1.95,6.15,7.7):0
 let gaze=mode===0||mode===1||mode===7?beat(.53,.62,2.28,2.42)-beat(4.32,4.44,5.94,6.11):0
 // After the first sustained look, a saccade leads a quicker turn to
 // the other shoulder. The upper spine follows with a softer delay.
 const pivot=mode===1?beat(3.28,4.199,5.837,6.816):0
 const swing=mode===1?beat(3.21,4.18,5.851,6.856):0
 const rollOut=mode==4?beat(.17,1.89,6.2,7.93):0, tuck=mode==4?beat(1.52,3.1,4.67,6.38):0
 // Lead the leg lift with a posterior pelvic roll. The lumbar and
 // thoracic segments round progressively and release out of phase.
 const curl=mode===4?beat(1.29,2.99,4.54,6.54):0
 const gather=mode===4?beat(1.55,3.22,4.83,6.29):0
 const listening=mode===8||grooming?brushBeat(.27,1.84,3.52,5.1):0
 const returnLook=mode===8||grooming?brushBeat(5.38,6.35,6.47,7.94):0
 let yaw=.057*wave+.038*sin(PI*t/2)+scanning*(look*.89-.64*back)+.24*salute+(eva?.357:.32)*show
 let tilt=.441*gather-.113*rollOut-.026+.036*cos(PI*t/2)+.026*wave+.079*scanning*back-.136*salute+.49*show+.12*pulse(3.57,.24)*salute
 let roll=-.038*wave-.02*breath-.083*look*scanning+.056*show
 // The idle performance is a quiet, closed smile. Keep the wider
 // grin for the little discovery in Orrery and for Contact.
 const hint=mode===0?beat(2.246,3.172,4.342,5.937):0
 const answer=mode===0?beat(2.118,2.94,4.8,6.124):0
 const uneven=mode===0?.317*pulse(2.97,.61)-.138*pulse(4.63,.658):0
 if(mode===0)gaze+=.819*beat(2.34,2.44,3.29,3.48)-.451*beat(4.793,4.919,5.13,5.61)
 let smile=(mode===0?hint*(.328+.052*pulse(3.266,.539)):.23*look)
 smile+=.37*show+.201*beat(2.341,3.05,4.04,5.245)*show+.137*salute+.067*salute*pulse(3.619,.79)
 if(mode===1){
   const first=beat(.5,1.56,3.216,4.115)
   const lag=pulse(4.136,.172)-.59*pulse(6.865,.211)
   yaw+=.89*(first-look)-.882*swing+.64*back-.158*lag
   tilt+=.137*pulse(3.653,.39)-.086*pulse(4.28,.27)+.082*pulse(6.31,.37)
   roll+=.109*pivot-.13*pulse(3.671,.33)+.056*pulse(6.233,.267)
   gaze+=-1.428*beat(3.055,3.202,3.594,4.28)+.65*beat(4.269,4.51,5.656,5.805)+1.01*beat(5.68,5.79,6.066,6.592)
   smile+=.229*beat(4.283,5.119,6.461,7.52)
 }
 if(mode===8){
   yaw+=-.378*listening+.443*returnLook
   tilt+=.162*listening-.113*beat(3.27,4.51,5.15,6.47)+.088*returnLook
   roll+=.134*listening-.115*beat(3.82,4.83,5.15,6.87)
   smile=.061+.158*listening+.311*beat(3.649,4.676,5.408,7.232)
   gaze=-1.94*beat(.25,.431,2.91,3.42)+2.17*beat(5.32,5.49,6.34,7.24)
 }
 if(check){
   const {head,roll:turn,read}=check
   // She hears the time signal before lifting the cuff. Her gaze leaves
   // the glass ahead of the hand, then the small acknowledgement follows.
   yaw=.22*beat(.161,.709,1.12,1.864)+(eva?.238:.115)*head-.016*turn-.052*wave
   tilt=.034+0.442*head+.032*turn-.064*beat(4.29,4.964,5.226,6.341)+.158*pulse(5.719,.163)
   roll=.036*wave+.087*head-.043*turn-.102*beat(5.093,5.712,6.269,7.332)
   gaze=2.95*beat(.071,.208,.936,1.413)-1.611*beat(4.241,4.395,4.664,5.072)
   smile=.067+.331*beat(4.057,5.074,6.25,7.557)+.062*pulse(3.17,.28)-.051*read
 }
 if(act){yaw=act.yaw;tilt=act.pitch;roll=act.roll;smile=act.smile}
 if(idle){
   yaw=layer("yaw",yaw);tilt=layer("pitch",tilt)
   roll=layer("roll",roll);smile=layer("smile",smile)
 }
 if(grooming){
   yaw=mix(yaw,(eva?.012:.139)-.367*listening+.252*returnLook+.042*wave,reachEar)
   tilt=mix(tilt,(eva?.037:-.124)+.161*listening-.107*brushBeat(3.27,4.51,5.15,6.47)+.079*returnLook,reachEar)
   roll=mix(roll,.101*listening-.096*brushBeat(3.82,4.83,5.15,6.87),reachEar)
   smile=mix(smile,.061+.142*listening+.34*brushBeat(3.649,4.676,5.408,7.232),reachEar)
 }
 if(prank){
   yaw+=prank.yaw;tilt+=prank.pitch;roll+=prank.roll
   smile=mix(smile,.089+prank.smile,prank.weight)
 }
 const corners=smile+(expression.smile||0)+part("smile")
 yaw=max(-1.23,min(1.23,yaw+part("yaw")));tilt=max(-.52,min(.66,tilt+part("pitch")));roll+=part("tilt");smile=max(-.75,min(1,corners))
 let blink=0
 for(let a of [.76,mode===0?4.035:3.79,6.13,...(mode===8?[2.38,5.51]:[])]){
 const vary=sin(47*a+mode*1.56)
   blink=max(blink,closeLids(t-a-.009,.085+.012*vary,.2-.037*vary,.017-.004*vary))
 }
 if(check)blink=max(closeLids(t-1.248),closeLids(t-4.038),closeLids(t-6.86,.081,.173))
 blink=layer("blink",act?act.blink:blink)
 if(grooming)blink=mix(blink,Math.max(closeLids(brushAt-2.35),closeLids(brushAt-5.55)),reachEar)
 if(prank)blink*=1-prank.attend
 const mouth=layer("open",act?.open??(.008+.012*breath+.055*show+.133*smooth(.55,.99,smile)))
 const opening=mouth+(expression.jaw||0)+part('jaw')+(prank ? .153*prank.laugh+.037*prank.cheek : 0)
 const open=max(0,min(1,opening))
 const cheeks=layer("squeeze",act?.squeeze??(.142*smile+.086*look+.087*answer))
 const press=cheeks+.142*smooth(.39,1.,smile)+(expression.squint||0)
 // During stance the plant travels at belt speed. Swing uses a cubic
 // return and an independent heel arc, with the ankle pivot under the shin.
 const neutral=mode===7
 const walking=mode===6,relaxed=!walking&&mode!==4&&!neutral
 // Move the pelvis over the supporting foot. The ribs turn back
 // towards centre, leaving space for the free hip to drop. Keep each
 // pair of soles stationary as the upper body changes its balance.
 const settle=eva||!relaxed?0:mode===2?.49:mode===8?.71:mode===1?.667:mode===5?.824:mode===3?.613:1
 // The Pilot rests her weight on the rear boot. Keep this separate
 // from settle, which also sets the entry to the performed clips.
 const atEase=mode===0?settle:0
 const hipTurn=part('pelvis')
 // A preroll sample must address the same step as the end of the loop.
 const cycle=gaitCadence*(walking&&t<0?t%8+8:t),phase=2*PI*cycle
 const original=walking&&walk==='original',raw=walking&&walk==='soma'
 const runway=walking&&walk==='runway'
 const last=original?(eva?priorPressureBoot:priorFlightBoot):
   runway?(eva?runwayEva:runwayBoot):eva?pressureBoot:flightBoot
 const stepPose=walking&&!original?[stridePose(last,cycle+.5),stridePose(last,cycle)]:null
 const stride=original?priorTorso(phase,eva,wave):stepPose?.[1]
 const shift=(check?-.994*check.balance:0)+(walking?stride.x:relaxed?(eva?2.24:3.88)+.365*wave+0.2569*settle:0)
 const travel=walking?stride.z:0
 const drop=walking?stride.y:relaxed?-(eva?.938:1.186)-(.087-.075*settle)*breath-0.024241*settle:0
 const bank=walking?stride.roll:relaxed?(eva?.043:.071)+(.011-.0063*settle)*wave+0.050167*settle:0
 if(walking||relaxed){
   bones[0]=combine(T([shift,drop,travel-1.700426*settle-.124*atEase]),around([0,95.26,0],ry(walking?stride.yaw:.165+.024*breath-0.045129*settle),rz(bank),rx(walking?stride.tilt:.044+0.00895*settle)))
 }
 if(hipTurn)bones[0]=mult(around([0,94,0],ry(hipTurn)),bones[0])
 let torso=(check?0.112*check.body:0)-.091*listening+.079*returnLook+(act?.torso||0)+.032*wave+scanning*(look*.29-back*.23)+.13*show+.052*salute
 if(mode===1)torso+=.29*(beat(.5,1.56,3.369,4.47)-look)+.23*back-.268*beat(3.426,4.514,6.009,7.15)
 bones[1]=combine(T([.35*wave,.34*breath,.13*breath]),around([0,105,0],ry(torso+part("torso")),rz(-.009*wave),rx(.009*breath+part("lean")+(check?(eva?.096:.068)*check.head:0))))
 if(walking||relaxed){
   const counter=walking?stride.chest:-.129+.036*settle
   const rise=walking?stride.rise:drop+1.267*settle
   // The rib cage takes up the footfall more slowly than the hip.
   // Counter the axial turn and the roll while keeping the gaze steady.
   const carriage=walking?stride.lean:-.018-.039*settle
   const rollChest=walking?stride.bank:-bank*(.41+.184*settle)
   const follow=original?.19*stride.sway+.254*travel:.552*settle+.42*travel
   // In the runway take the hip moves past the centre of balance while
   // the ribcage stays over it. Save most of the lateral travel for the belt.
   const sideGain=original?.708:runway?(eva?.55:.386):walking?.754:.615-.431*settle-.021*atEase
   bones[1]=combine(T([shift*sideGain,rise,follow+.051*atEase]),around([0,116,0],ry(counter),rz(rollChest),rx(carriage)),bones[1])
   yaw-=.78*counter+(.106+.025*live)*atEase
   roll+=walking&&!original?-.74*rollChest:.48*bank+.060*settle
   tilt+=.139*settle+(.073*live-.002)*atEase+(walking?.038-.012*cos(2*phase-.725)-.544*(carriage-(original?stride.baseLean:.056))+(eva?0:original?.066:.042):0)
   if(runway){
     // Keep the eyes on a distant mark. The last glance leads the turn
     // of the head and the return of the chin is slower than the eyes.
     const glance=beat(4.54,5.21,5.69,6.53),weight=eva?.62:1
     yaw+=-.041*wave-.019*breath-.114*counter-.113*glance*weight
     tilt+=-.087-.027*cos(PI*t/2)-.022*wave+.011*cos(2*phase-.725)-.018*glance
     roll+=.024*wave+.014*breath-.025*glance*weight
   }
 }
 if(neutral){
   bones[1]=around([0,108,0],ry(part("torso")),rx(part("lean")))
   yaw=part('yaw');tilt=part('pitch');roll=part('tilt')
 }else if(hipTurn)bones[1]=mult(around([0,107,0],ry(hipTurn*.32)),bones[1])
 if(mode===4){
   const flex=eva?.917:1.
   bones[0]=mult(bones[0],around([0,95.26,-1.1],rx(-.457*curl*flex)))
   bones[22]=mult(bones[0],around([0,109.64,.7],rx(.372*curl*flex)))
   bones[23]=mult(bones[22],around([0,117.36,-.26],rx(.394*tuck*flex)))
   bones[1]=combine(bones[23],around([0,126.97,.43],rx(0.350*gather*flex)),bones[1])
 }
 if(gesture&&mode!==4){
   bones[0]=gestureFrame(bones[0],gesture,0,[0,95.26,-1.1])
   bones[1]=gestureFrame(bones[1],gesture,6,[0,116,0])
   tilt+=gesture[12];yaw+=gesture[13];roll+=gesture[14]
 }
 // Transfer balance toward the planted leg when a foot is lifted.
 const liftFoot=id=>smooth(1.3,23,Math.max(part('legY'+id),.61*(hypot(part('legX'+id),part('legZ'+id))-18)))
 const weight=(relaxed||neutral)&&!walking?liftFoot("L")-liftFoot("R"):0
 const balance=weight*((relaxed?5.3-3.04*Math.sign(weight):6.3))
 if(weight){
   bones[0]=combine(T([balance,-.52*abs(weight),0]),around([0,95.26,0],rz(-weight*.054)),bones[0])
   bones[1]=combine(T([balance*1.49,-.41*abs(weight),0]),around([0,119,0],rz(-weight*.081)),bones[1])
 }
 // Distribute a nod between the base of the cervical column and the
 // skull joint. The head travels forward on flexion instead of pivoting
 // the point of the chin through the throat and into the suit.
 // Couple the extremes of head tilt and turn, taking up the final degrees
 // of flexion in the column before the chin reaches the raised welt.
 const down=smooth(.295,.65,tilt)
 tilt-=down*(.073+.055*smooth(.16,.45,abs(roll))+.027*smooth(.3,1.2,abs(yaw)))
 // The swept clearance of the jaw around the raised welt was measured
 // throughout a turn and a nod. Finish the look with the eyes as the
 // chin approaches the suit. The rigid EVA ring has less travel.
 const reach=eva
   ? .451-.181*(1-cos(yaw))-.169*roll*roll+.098*roll*sin(yaw)-.07*open
   : .527-.108*(1-cos(yaw))-.153*roll*roll+.039*roll*sin(yaw)-.061*open
 const brake=eva?.093:.071
 const extra=max(0,tilt-reach+brake)
 const gazeDrop=extra-brake*(1-exp(-extra/brake))
 tilt-=gazeDrop
 const cervicalShare=.416+.054*down
 // The base of the neck leads a downward look. Keep lateral tilt
 // independent so glancing over a shoulder preserves the clavicle gap.
 const nodShare=mix(cervicalShare,0.666,smooth(.008,.226,tilt))
 bones[2]=combine(bones[1],T([0,0,0.31]),
   around([0,145.78,-.887],ry(yaw),rz(cervicalShare*roll),rx(nodShare*tilt)),
   T([0,0,0.41]),
   around([0,154.41,-.977],rx((1-nodShare)*tilt),rz((1-cervicalShare)*roll)),T([0,-0.8090,0]))
 const hipY=95.26,kneeY=52.77,kneeX=9.71
 for(let j=0;j<2;j++){
 let side=2*j-1
 let fold=rollOut*(.426+.214*side+.09*wave)+tuck*(1.103-side*.168+(eva?.231:.364))
 fold=mix(fold,(eva?1.774:1.853)+side*.077+.023*wave,tuck*tuck)
 // Keep the leading shin closer. The trailing knee opens a few
 // degrees sooner, carrying its own glove with it during contact.
 let knee=rollOut*(.715+.294*side+.115*wave)+gather*(1.316-.269*side+(eva?.242:.287))+(j?.037:-.034)*tuck*tuck
 bones[50+j]=around([side*8,hipY,-1.1],rz(side*rollOut*(.188-.095*gather)),rx(-fold))
 bones[52+j]=mult(bones[50+j],around([side*kneeX,kneeY,.6],rx(knee)))
 }
 for(let j=0;j<2;j++){
   let s=2*j-1,id=s<0?'L':'R'
   let control=k=>part(k+id)
   let p=[s*8,hipY,-1.1],q=[s*kneeX,kneeY,.6],r=[s*12.5,11-shankRise,0]
   const femur=minus(p,q),tibia=minus(q,r)
   const thighSq=dot(femur,femur),shinSq=dot(tibia,tibia)
   const extension=sqrt(thighSq)+sqrt(shinSq)-.021
   let offset=[control('legX'),control('legY'),control('legZ')]
   if(relaxed||walking||(neutral&&weight)){
     const root=point(bones[0],p)
     const step=(cycle+(j?0:.5))%1
     const support=last.plant,flight=1-support
     const swing=max(0,(step-support)/flight)
     const sweep=sin(PI*swing)
     const swingPose=original?priorSwing(last,step,swing,sweep,eva):
       walking?fittedSwing(last,step,swing,sweep,stepPose[j]):null
     const {advance,air,load}=swingPose||{advance:0,air:0,load:0}
     const travelZ=last.distance*(advance-step)
     let z=neutral?0:walking?last.strike+travelZ:s<0?(eva?6.86:7.93-.990486*settle):(eva?-5.24:-5.58-2.791205*settle)
     const widen=sweep*sweep*(1.+.16*cos(PI*swing))
     let x=neutral?12.5:walking?last.lane+last.widen*widen:(eva?13.36:13.82+1.3115*settle)-(eva?2.55:3.17+1.5909*settle)*s
     // Keep the free leg on the floor as it comes forward. Its knee
     // tracks the open toe, with the hip over the rear ankle.
     z+=atEase*(s<0?.732:-1.174)
     x-=atEase*(.209+.128*s)
     // Roll the ankle about the actual support point. Flexion carries
     // the foot with the lower leg when dragged off the floor.
     const pitch=(swingPose?.pitch??0)+control('toe')
     const [supported,travel,flex]=bootContact(eva,pitch,load)
     sole[j]=flex
     const turn=neutral?0:s*(walking?last.turn:j?.116-.005*settle:.25-0.077000*settle)
     const roll=walking?travel:0
     let goal=[s*x+sin(turn)*roll,supported-shankRise+air,z+cos(turn)*roll]
     goal[0]=s*max(runway?1.52:walking?3.05:4.8,goal[0]*s);goal[1]=max(supported-shankRise,goal[1])
     const axis=unit(minus(goal,root)),length=max(24,min(extension,hypot(...minus(goal,root))))
     const projection=(length*length+thighSq-shinSq)/(2*length)
     const side=[1,0,neutral?0:-s*(walking?swingPose.side:j?.069+0.012642*settle+.015*atEase:.209-0.083000*settle-.061*atEase)]
     const bend=unit(cross(axis,side))
     const mid=plus(plus(root,scale(axis,projection)),scale(bend,sqrt(max(0,thighSq-projection*projection))))
     goal=plus(root,scale(axis,length))
     bones[50+j]=along(p,q,root,mid,side)
     bones[52+j]=along(q,r,mid,goal,side)
     bones[61+j]=combine(T(goal),ry(turn),rx(pitch),T(scale(r,-1)))
   }else{
   if(hipTurn||mode===4){
     bones[50+j]=mult(bones[0],bones[50+j])
     bones[52+j]=mult(bones[0],bones[52+j])
   }
   bones[61+j]=mult(bones[52+j],around(r,rx(control('toe')+rollOut*(.208-.036*s+.303*gather-.045*wave))))
   }
   // Keep drag controls in the sagittal plane of the moving pelvis.
   // Clamp *angles* before reconstructing both links. Projecting only the
   // reach lets the ankle pass the hip and flips the knee pole through π.
   const drive=hypot(...offset)
   if(drive>.001){
     const root=point(bones[0],p)
     const restK=point(bones[50+j],q),restA=point(bones[52+j],r)
     const drag=mode===4?smooth(0.32,29.6,drive):smooth(0,5.6,drive)
     let v=plus(restA,offset)
     const lifted=smooth(11.22,21.5,v[1]+shankRise)
     const turn=(mode===4?0:walking?.092:.155)*s+hipTurn*.42
     const fwd=[sin(turn),0,cos(turn)],side=[cos(turn),0,-sin(turn)]
     v[0]=balance+s*max(6.+lifted*1.95,(v[0]-balance)*s)
     v[1]=max(11.-shankRise,v[1])
     const d=minus(v,root)
     const vert=max(13,-d[1])
     const z=dot(d,fwd)
     const x=s*max(eva?-.68:-3.08,dot(d,side)*s)
     const open=Math.atan2(x,vert)
     // Limit the opening relative to the tilted pelvis. When folded
     // tightly the inner seam cannot take a split in the other direction.
     const heading=Math.atan2(z,hypot(x,vert))
     const thigh=sqrt(thighSq),shin=sqrt(shinSq)
     const folded=sqrt(thighSq+shinSq+2*thigh*shin*cos((eva?1.96:2.133)+0.172*curl))
     const length=max(folded,min(extension,hypot(x,vert,z)))
     const inner=Math.acos(min(1,(length*length+thighSq-shinSq)/(2*length*thigh)))
     const outer=Math.acos(min(1,(length*length+shinSq-thighSq)/(2*length*shin)))
     const room=.858-curl*(.324+.185*(1-smooth(.13,1.35,heading+inner)))
     const bank=s*min(eva?min(.49,room):room,s*open)
     const pitch=max(-.346+.536*curl,min((eva?1.443:1.761)+(.374+0.15)*curl-.19*abs(bank),heading+inner))
     const shinPitch=pitch-inner-outer
     // With a high thigh, abduction comes from external rotation.
     // Rotating the sagittal plane around Z past horizontal would fold
     // a raised knee back through its partner.
     const high=smooth(.57,1.49,pitch)
     const spread=s*max(0,bank*s)*high
     const roll=bank*(1-high)
     const sideV=plus(scale(side,cos(spread)),scale(fwd,-sin(spread)))
     const forward=plus(scale(fwd,cos(spread)),scale(side,sin(spread)))
     const down=plus(scale(sideV,sin(roll)),[0,-cos(roll),0])
     const pole=plus(scale(sideV,cos(roll)),[0,sin(roll),0])
     const go=a=>plus(scale(down,cos(a)),scale(forward,sin(a)))
     const dirA=unit(blend(unit(minus(restK,root)),go(pitch),drag))
     const dirB=unit(blend(unit(minus(restA,restK)),go(shinPitch),drag))
     const mid=plus(root,scale(dirA,thigh)),ankle=plus(mid,scale(dirB,shin))
     const xaxis=n=>unit(blend(bones[n].slice(0,3),pole,drag))
     bones[50+j]=along(p,q,root,mid,xaxis(50+j))
     bones[52+j]=along(q,r,mid,ankle,xaxis(52+j))
     const foot=bones[61+j]
     // As the boot leaves the floor the tibia carries it. Blend the
     // angle of the ankle inside its available range of motion.
     const elevated=smooth(12.1,23.7,ankle[1]+shankRise)
     const footPitch=-shinPitch+max(-.365,min(.45,shinPitch+.213))+control('toe')*.7
     const shoe=combine(ry(turn+spread),rz(roll*elevated*.79),rx(footPitch))
     const footX=unit(blend(foot.slice(0,3),shoe.slice(0,3),drag*elevated))
     const footY=unit(blend(foot.slice(4,7),shoe.slice(4,7),drag*elevated))
     const footZ=unit(cross(footX,footY))
     bones[61+j]=combine(T(ankle),frame(cross(footY,footZ),footY,footZ),T(scale(r,-1)))
   }
 }
 if(expression.anchors){
   if(raw)applySomaPose(t,eva,bones)
   return bones
 }
 for(let s of [-1,1]){
 const id=s<0?'L':'R',control=k=>part(k+id)
 const swayE=walking?.097*sin(phase-.68):.03*breath
 const dangle=control('pendant')-.64*roll+.29*swayE
 // As the hoop comes back toward the jaw the lobe arrests its
 // swing. Soften that contact over the last few degrees.
 const earArc=s*dangle
 const earSwing=s*(earArc<-.063?-.063+.179*Math.tanh((earArc+.063)/.179):earArc)
 const earPitch=control('pendantPitch')-.66*tilt+s*swayE-.38*gather
 bones[s<0?59:60]=mult(bones[2],around([s*7.723,156.994,.55],rz(earSwing),rx(max(-1.34,min(1.24,earPitch)))))
 let b=s<0?3:25,S=[s*13.72,138.87,-.4],E=[s*18.16,110.93,.66],W=[s*23,86.42,2.6],palm=[s*23,81,2.6]
 const upper=hypot(...minus(E,S)),lower=hypot(...minus(W,E))
 // The clavicle elevates and protracts with the humerus.
 let shoulder=point(bones[1],[s*(eva?13.6:12.851),eva?138.79:139.233,-.344]),start=point(bones[1],[s*(26.1+.44*breath),85.23,6+wave*1.7])
 if(relaxed){
   // Hang the wrist beside the thigh, following the pelvic shift. Let
   // the upper arm counter the twist of the ribs above the planted leg.
   const stay=point(bones[0],[s*(eva?26.72:23.23),90.86,1.37])
   const low=point(bones[1],[s*(eva?26.87:23.41),90.63,.75])
   start=blend(low,stay,.671)
   start[0]+=s*(.173*breath+.27*wave-0.681*settle)+1.35*settle
   // The outer binding and thigh patch sit proud of the pattern.
   // Keep the hanging fingertips clear when the pelvis travels back.
   if(s<0)start[0]-=(.814+.287*settle)*(eva?0.:1.)
   start[1]-=(0.52+1.653*s)*settle
   if(s<0)start[0]-=.109*atEase
   else{
    // Allow the turned cuff to clear the raised hip piping on exhale.
    start[0]+=atEase*(.043+.405*smooth(.11,1.756,-breath-wave))
    // Live breathing is independent of the 40-second phrasing. Allow
    // the Pilot cuff to pass the thigh binding even on a deep exhale.
    if(!eva)start[0]+=.32*live+(check?.238:0)
    start[2]-=1.858*atEase
   }
   start[2]+=s*1.872+.383*breath+.476*wave+settle*(2.771-2.005*s)-(s<0&&!eva?(10.84*settle+3.486*(1.-settle)):0)
 }
 if(neutral)start=point(bones[1],[s*(eva?35:33.4),94.91,2.74])
 // The clavicle leads the humerus, the forearm and finally the hand.
 // Carry the two arm directions in chest space so posing a turn or
 // lean also moves the hand target used by the live reach solver.
 const gait=stepPose?.[s>0?1:0]
 let gaitArm,gaitFore
 if(original){
   // The wrist follows the shoulder a fraction of a beat later.
   // Let the returning hand clear the moving hip, then swing inwards.
   const drive=s*cos(phase-(eva?.302:.159)-.038*s+.017*breath)
   const back=.5*(drive+sqrt(drive*drive+.018))
   const pass=max(0,s*sin(phase-.121))**4
   const chute=(eva?26.49:23.39)+1.33*drive-.29*drive*drive+.364*sin(2*phase-.163)+(eva?1.48:1.18)*pass
   const span=(eva?14.38:15.64)+.473*s+.157*breath
   const lead=eva?0:back-drive
   const swingIn=chute-.718*lead
   const forward=(eva?5.71:12.42)-drive*span-(eva?1.32:6.25)*back+7.794*lead
   start=point(bones[1],[s*swingIn,91.28+1.18*drive*drive-.713*drive+2.17*lead,forward])
 }else if(walking){
   shoulder=point(bones[1],[s*(eva?13.56:12.82),(eva?138.89:139.39)+gait.lift,-.344+gait.forward])
   const aim=(pitch,side)=>{
     const reach=sqrt(1-side*side)
     const local=[s*side,-cos(pitch+stride.lean)*reach,sin(pitch+stride.lean)*reach]
     return minus(point(bones[1],local),bones[1].slice(12,15))
   }
   gaitArm=aim(gait.upper+.009*s+.007*breath,gait.side)
   gaitFore=aim(gait.lower+.011*s+.012*breath,gait.fore)
   start=plus(shoulder,plus(scale(gaitArm,upper),scale(gaitFore,lower)))
 }
 let saluteW=point(bones[2],[21.79,159.91,14.149])
 // Float the gauntlet outside the inflated hip before spreading
 // the arms. This offset vanishes at full reach, ahead of the tuck.
 if(eva&&mode===4)start[0]+=3.159*s
 let a=s>0?salute:0,h=s>0?show:0
 let travel=mode==2&&s>0?beat(.5,1.24,1.27,1.92)+beat(4.23,4.89,4.92,5.96):0
 let target=blend(blend(start,saluteW,a),[24+1.25*sin(PI*t/2),122+breath*1.2+(eva?2.04:0),29],h)
 target=plus(target,[travel*11,0,travel*14])
 // Reach along the tibia as the lower body gathers. Measure the target
 // after leg IK so the fingers follow a lifted shin throughout a turn.
 const j=s<0?0:1
 let knee=point(bones[52+j],[s*kneeX,kneeY,.6])
 let ankle=point(bones[52+j],[s*12.5,11-shankRise,0])
 // Fit the palm frame to the curved shin. Hold it in tibia coordinates
 // so the fingers travel with their support through the tuck.
 let contactFrame
 let crook=plus(knee,[s*11,-3.62+.27*s,-3.34])
 if(mode===4){
   contactFrame=combine(bones[52+j],T([s*(eva?20.23846:18.848),legHeight(eva?27.15414:30.83441),(eva?-4.67418:-5.3402)]),ry(s*(eva?-.41642:-.26542)),rx((eva?-1.38545:-1.41171)),rz(s*(eva?.30934:.16789)))
   crook=point(contactFrame,[0,0,0])
 }
 let extended=[s*(58+4*wave),122+8*s+6*breath,13+6*s*wave]
 // The trailing glove travels farther around the leg, especially
 // over the rigid kneepad. Give that arm time to finish the reach
 // before aligning the palm to the shin.
 const overPad=eva&&s<0
 const arrival=j?3.216:overPad?3.27:3.147
 // Peel the fingers away first. A pulled boot can leave the
 // reach envelope of the arm before the leg finishes extending.
 const legTravel=hypot(control('legX'),control('legY'),control('legZ'))
 const reach=hypot(control('armX'),control('armY'),control('armZ'))
 const letGo=mode===4?smooth(0,24,legTravel):0
 const hold=mode===4?beat(1.42+.065*s,arrival,4.56+.056*s,6.03-.06*s):0
 const locked=hold*(1.-letGo)
 const unhook=locked*smooth(0,18.21,reach)
 const close=locked*(1.-unhook)
 if(letGo)extended=blend(extended,[s*34.3,113.61,23.5],hold)
 target=blend(target,blend(extended,crook,locked),rollOut)
 target[2]+=locked*(1.-locked)*(eva?50:47)*(1.-0.653*letGo*hold)
 // A short hand-to-hair gesture. Work backwards from the index pad,
 // then solve the elbow with the same two-link constraint as a reach.
 const brush=(mode===8||grooming)&&s>0?brushBeat(.34,2.162,3.25,5.46):0
 const scoop=(mode===8||grooming)&&s>0?brushBeat(1.112,2.121,3.18,4.76):0
 const comb=smooth(2.084,3.165,brushAt),crest=sin(PI*comb)
 let fingerLine,dorsal
 if(brush){
   const tip=point(bones[2],[(eva?6.91:6.71)+4.01*comb-1.98*comb*comb+.39*crest
      + .926*exp(-(((comb-.63)/.231)**2)),161.68+1.41*crest-1.48*comb,6.86-9.68*comb])
   const axis=unit([-.13-.22*comb,.796+.043*comb,-.629+.118*comb])
   const grasp=mult(bones[2],basis([0,0,0],axis,[1,.172-.314*comb,-.274-.346*comb]))
   fingerLine=scale(grasp.slice(4,7),-1)
   dorsal=grasp.slice(0,3)
   const pad=plus(plus(scale(dorsal,-2.37),scale(fingerLine,15.47)),scale(grasp.slice(8,11),3.04))
   const destination=minus(tip,pad)
   const travel=4*brush*(1-brush)
   const release=smooth(3.31,4.16,brushAt)
   target=plus(blend(start,destination,brush),scale([8.14+3.1*release,-9.1,14.91-4.19*release],travel))
 }
 // In a grasp the thumb swings through a much larger radius than the
 // relaxed palm. Abduct the hanging arm by the swept distance during
 // opposition, release it as the hand extends away from the hip.
 // Put the new target upstream of drag correction. The shoulder moves
 // with the yoke, and a hand picked up halfway through still starts here.
 const cue=s>0?check:null
 let reachAxis,belowAxis
 if(cue){
   const f=cue.turn,r=cue.roll
   reachAxis=unit(plus(cue.arm,[(eva?.071:.043)*f,(eva?.123:.076)*f+.021*r,.012*f]))
   belowAxis=unit(plus(cue.fore,[(eva?.051:0)*f,-.118*f+.064*r,.12*f]))
   const steerPoint=plus(shoulder,plus(scale(reachAxis,hypot(...minus(E,S))),scale(belowAxis,hypot(...minus(W,E)))))
   target=blend(target,steerPoint,cue.active)
 }
 const manual=control('curl')
 // Release the fingers before turning the thumb into opposition. A direct
 // blend between closed grips would pass the thumb through the index.
 const precision=control('pinch')
 const poses=flexDigits(control,manual,eva)
 const amount=x=>smooth(0,.94,x)*(1.-close)*(1.-scoop)*(1.-locked*(1.-smooth(15.8,24.,reach)))
 const open=x=>smooth(0,-.21,x)*(1.-close)*(1.-scoop)
 const canFold=1.-smooth(0,.53,precision)
 const fist=amount(poses?poses[4]:manual)*canFold
 const pinch=amount(manual)*smooth(.47,1.,precision)
 pressing[+(s>0)]=pinch>.79
 const spread=open(poses?poses[4]:manual)
 if(fist>0&&mode!==4){
   const travel=smooth(124.,81.,target[1])*smooth(32.,9.,abs(target[2]))
   const mid=4*fist*(1.-fist)
   const clearance=(eva?2.41:1.69)*fist+(eva?3.46:2.85)*mid
   target[0]+=s*clearance*travel
 }
 const legDrag=smooth(.02,13,legTravel)
 if(legDrag){
   // Let the forearm clear the swept volume of the raised thigh.
   // In the tumble the hand releases the shin when the user pulls it
   // out of range. The reference pose remains the contact target.
   const hip=point(bones[50+j],[s*8,hipY,-1.1])
   const spread=max(0,s*(knee[0]-hip[0]))
   const clearance=(1.-smooth(10,34,abs(knee[2]-hip[2])))*smooth(6,27,spread)
   if(mode!==4){
     target[0]+=s*legDrag*(clearance*17.6+liftFoot(id)*4.1)
     target[1]+=legDrag*(1.35+clearance*5.2)
     target[2]+=legDrag*clearance*3.6
   }else{
     // A released hand still reaches beyond the wrist. Carry the
     // thumb outside a raised abducted knee as the boot is dragged
     // forwards. This has zero weight during the animated grip.
     const highShin=smooth(94,109,knee[1])*smooth(9,20,spread)*smooth(20,30,knee[2]-hip[2])
     target[0]+=s*legDrag*(3.5+clearance*11.86+2.375*highShin*letGo)
     target[1]-=0.682*legDrag
     target[2]+=legDrag*3.41
   }
 }
 const intent=smooth(0,13.58,reach)
 const steer=intent*(1.-locked)+locked*smooth(0,18.993,reach)
 const right=scale(bones[1].slice(0,3),s)
 const up=bones[1].slice(4,7),ahead=bones[1].slice(8,11)
 const chest=point(bones[1],[0,S[1],0])
 const toBody=(x,y,z)=>plus(plus(scale(right,x),scale(up,y)),scale(ahead,z))
 let crossed=0
 if(reach&&unhook){
   // Let go at the fingers first. Sweep around the outside of the
   // shin before turning the wrist, even on a straight inward tug.
   const clearance=smooth(0,11.404,reach)*locked
   target[0]+=s*(5.691+(eva?.83:0))*clearance
   target[2]+=clearance*2.04
 }
 if(steer){
   const start=target
   const change=plus(target,[control('armX'),control('armY'),control('armZ')+steer*(4.23+min(23,max(0,control('armY'))*.45))])
   const delta=minus(change,chest)
   let x=dot(delta,right),y=dot(delta,up),z=dot(delta,ahead)
   // Project cross-body reaches around the convex hull of the rib
   // cage. Protraction at the clavicle gives the forearm room.
   const pad=eva?2.41:0
   // Carry the curled fingertips around the leading edge of the
   // fitted front. Near the hip the hand can come closer to the body.
   const chestWall=smooth(-38,-14,y)*(1.-smooth(5,21,y))
   const inner=1-smooth(11+pad+3.620*chestWall,25+pad+1.670*chestWall,x)
   const cross=smooth(12,-22,x)
   const high=smooth(-26,2,y)
   const low=smooth(-14,-49,y)
   x=max(-7.2-5.2*high+pad+low*18.95,x)
   y=min(49.,max(-55.,y))
   crossed=cross*steer
   const front=inner*(21.4+pad+3.66*high+cross*4.47+0.92*chestWall)
   z=max(z,mix(-33.,front+4.86*smooth(-21,-49,y),1-smooth(26+pad,35+pad,x)))
   z=max(z,-32+max(0,y)*.66)
   const lateral=low*(1-smooth(9.,19.,abs(z)))
   if(lateral){
     // Reserve the thumb's sweep when crossing the hip in a fist.
     const sweep=fist*(2.-fist)*2.09
     x+=max(0.,28.14+pad+sweep-x)*lateral
   }
   const sky=smooth(12.,31.,y)
   z=max(z,-32+sky*(43.-12.*smooth(18.,32.,x)))
   // Route a high cross-body reach in front of the face. A target
   // beyond arm's length is projected along this protected direction.
   const faceLine=sky*(1-smooth(5.5,25.1+pad,x))
   z=max(z,mix(-24.,.91*y+8.74+pad,faceLine))
   const carry=plus(chest,toBody(x,y,z))
   target=blend(change,carry,steer)
   if(hold){
     // The swing arm has two jobs here. A hand that has left the
     // leg can still travel vertically, forward and back, with the
     // near limit supplied by the raised knee rather than the ribs.
     const u=max(-1.38,control('armX')*s)
     const safe=29.4+(eva?2.4:0)+6.43*smooth(13.,34.,-control('armY'))
     const pos=plus(start,scale([s*u,control('armY'),control('armZ')],steer))
     pos[0]=s*mix(pos[0]*s,max(safe,pos[0]*s),smooth(0,18.21,reach))
     target=blend(target,pos,locked)
     // The shin remains in the way while the leg starts to unfold.
     // Keep the clearance through that crossover. At long extensions
     // the two-link solve brings the palm closer to the pad again.
     const guard=smooth(79,108,knee[1])*smooth(0.16,0.66,locked)*smooth(0,19.821,reach)
     const depth=smooth(24.,42.,target[2])*(1.-smooth(44.,67.,target[2]))
     target[0]+=s*guard*max(0,safe+1.82*depth-target[0]*s)
   }
   {
     // Measure clearance at the moving pelvis. Starting from the
     // hanging wrist keeps the first few millimetres of drag continuous.
     // The outside of the fist takes a wider arc past the hip.
     const hip=point(bones[0],[s*8,hipY,-1.1])
     const side=scale(bones[0].slice(0,3),s)
     const local=minus(target,hip)
     const depth=dot(local,bones[0].slice(8,11))
     const d=dot(local,bones[0].slice(4,7))
     const across=dot(local,side)
     const enter=smooth(30.18,15.63,d)*(1.-smooth(9.333,30.17,abs(depth-.97)))
     const limit=28.176-8.+(eva?2.41:0)+1.86*fist*(2.-fist)
     const origin=min(limit,dot(minus(start,hip),side))
     const driven=mix(origin,limit,smooth(0,10.84,reach))
     target=plus(target,scale(side,max(0.,driven-across)*enter*(1.-locked)))
   }
   shoulder=plus(shoulder,toBody(-.23*crossed,.72*crossed,4.15*crossed))
 }
 let padReach=0
 const elevation=smooth(112,155,target[1])
 shoulder=plus(shoulder,scale([-.72*s,1.59,1.27*smooth(4,24,target[2])],elevation))
 if(steer){
   const way=unit(minus(target,shoulder)),rise=dot(way,up)
   const high=steer*smooth(-.34,.826,rise)
   const away=steer*smooth(-.677,.14,rise)*smooth(.24,.86,dot(way,right))
   const inFront=steer*(1.-smooth(.04,.74,dot(way,right)))*smooth(2.,16.,dot(minus(target,chest),ahead))
   // Route the rigid pressure sleeve past the side of the ribs.
   // A low reach draws the scapula forward before the elbow extends.
   padReach=inFront*(1.-smooth(-.31,.179,rise))*(eva?1.:0.397)
   shoulder=plus(shoulder,toBody(.64*inFront-.87*high+0.94*padReach,
     1.78*high+.431*away+0.36*padReach,.56*inFront-1.37*away+1.42*padReach))
 }
 if(original){
   const shrug=eva?0:1.3*smooth(-.2,1.,-s*cos(phase-.23))
   shoulder=plus(shoulder,toBody(-.15,.37*s*sin(phase-.36)+shrug,-1.23*s*cos(phase-.292)))
 }
 if(settle)shoulder=plus(shoulder,scale([-s*.561+0.374,1.123+.659*s,-1.687-.762*s],settle*(1-a)*(1-h)*(1-brush)))
 // Rest the clavicles back and down as the arms come to a stop.
 if(atEase)shoulder=plus(shoulder,[0,-(s>0?.325:.428)*atEase,-(s>0?.546:.428)*atEase])
 if(brush)shoulder=plus(shoulder,[.63*brush,-.17*brush,.61*brush])
 if(mode===4){
   const lower=overPad?2.987:eva?1.627:.92
   shoulder=plus(shoulder,scale([.55*s,-lower,eva?3.14:2.51],close))
 }
 // Ease the last few centimetres of extension. A hard distance clamp
 // amplifies the velocity of the elbow at near-straight configurations.
 let dir=unit(minus(target,shoulder))
 let slack=(relaxed||walking)?(1.-smooth(0,.31,max(a,h,brush,.31*steer,legDrag))):0
 let limit=upper+lower-mix(.195,.11,slack)-1.48*padReach,soft=mix(3.85,1.086,slack)
 if(eva&&mode===4)soft=mix(soft,2.23,smooth(.381,.964,close))
 // Ease through maximum elbow flexion. A hard minimum radius stops
 // the hand for one frame as it comes off the ear. Integrate a smooth
 // step over a narrow interval at contact, then widen it on release.
 const flex=eva?17.81-1.36*brush*comb:15.5
 const radial=hypot(...minus(target,shoulder))
 let distance=max(flex,radial)
 if(brush){
   const width=.86+2.48*smooth(3.28,3.74,t)
   if(abs(radial-flex)<width){
     const u=.5+.5*(radial-flex)/width
     distance=flex+width*u*u*u*(2-u)
   }
 }
 let D=distance<=limit-soft?distance:limit-soft*exp((limit-soft-distance)/soft)
 if(relaxed&&!eva){
   // Keep a small, soft bend in the hanging arm. Solving the angle
   // prevents changes in torso yaw from pumping the elbows backwards.
   // A hanging forearm should descend beside the thigh. Keep a little
   // extra flexion on the hand that trails the weight shift.
   const bend=.191+.008*s+.016*sin(phase*.5+.577*s)-.009*breath
                 +atEase*(s>0?-0.057:.016)
   const chord=sqrt(upper*upper+lower*lower+2*upper*lower*cos(bend))
   D=mix(D,chord,slack*(.873+.118*atEase))
 }
 if(original){
   // Set elbow flexion directly, accounting for the inertia of the
   // forearm. Peak flexion lags the upper arm as the hand swings back.
   // Release the constraint when a wrist or leg is being steered.
   const swing=phase-.794-.062*s
   // As the forearm carries past the hip it folds ahead of the hand,
   // then lengthens through mid-swing. Keep the pressure suit stiffer.
   const catchArm=eva?0:.28*smooth(-.396,.965,-s*cos(phase-.428-.062*s))
   const bend=.344-(eva?.151:.182)*s*cos(swing)+.037*cos(2*swing+.46)+.012*wave+catchArm
   const chord=sqrt(upper*upper+lower*lower+2*upper*lower*cos(bend))
   D=mix(D,chord,slack)
 }else if(walking){
   // Preserve both bone lengths and blend out of the captured bend
   // before the user takes over the elbow with a reach.
   const chord=sqrt(upper*upper+lower*lower+2*upper*lower*dot(gaitArm,gaitFore))
   D=mix(D,chord,slack)
 }
 const el=(D*D+upper*upper-lower*lower)/(2*D)
 let wrist=plus(shoulder,scale(dir,D)),pole=[s*((original?(eva?.436:.287)-.084*s*cos(phase-.51):relaxed?(eva?.641:.438-(s<0?.695:0.289)*settle):.39)+1.61*a+steer*.55),-.8,-1.3+1.56*a+.45*h]
 if(walking&&!original)pole=blend(pole,unit(minus(gaitArm,gaitFore)),slack)
 // Keep the elbows low as the arms circle the raised knees.
 if(mode===4)pole=blend(pole,[s*mix(.7,eva?.941:.47,close),-.48-(overPad?.76:.51)*close,-.8+.23*close],rollOut)
 if(brush){
   pole=blend(pole,[.42+.18*comb,-1.28,.754],smooth(0,.87,brush))
   // During the release, carry the elbow clear of the ribbed facing
   // before turning the palm back down. Leave the fingertip path fixed.
   pole[0]+=(eva?.176:.099)*brushBeat(3.324,3.954,4.116,4.867)*brush
 }
 if(steer){
   const forward=dot(dir,ahead)
   const back=1-smooth(-.6,-.09,forward)
   const across=smooth(.12,-.46,dot(dir,right))
   const elbowPole=toBody(1.19+1.07*across+.49*back,-.69-.36*crossed,-1.084+1.503*across+.361*back)
   pole=blend(pole,elbowPole,steer)
 }
 let elbow=plus(plus(shoulder,scale(dir,el)),scale(unit(minus(pole,scale(dir,dot(pole,dir)))),sqrt(max(0,upper*upper-el*el))))
 if(cue){
   const gain=cue.active*(1.-steer)*(1.-legDrag)
   const raise=cue.turn
   // Reconstruct at Mira's bone lengths. Both tangent vectors are unit
   // length at the start and end, including the blend to the live IK.
   shoulder=plus(shoulder,scale([1.334,0.205,2.147],gain*raise))
   const upperLine=unit(blend(unit(minus(elbow,shoulder)),reachAxis,gain))
   const lowerLine=unit(blend(unit(minus(wrist,elbow)),belowAxis,gain))
   elbow=plus(shoulder,scale(upperLine,upper))
   wrist=plus(elbow,scale(lowerLine,lower))
 }
 // The in-between is transferred in directions. Rebuild at Mira's link
 // lengths and give the reach solver back control over a dragged limb.
 const arcStart=s>0?15:27
 const gain=gesture?(1-smooth(0,38,reach))*(1-legDrag):0
 const blockedElbow=elbow,blockedWrist=wrist
 if(gain){
   const humerus=gestureTurn(gesture,arcStart+3,unit(minus(elbow,shoulder)),gain)
   const radius=gestureTurn(gesture,arcStart+6,unit(minus(wrist,elbow)),gain)
   shoulder=plus(shoulder,scale(gesture.slice(arcStart,arcStart+3),gain))
   elbow=plus(shoulder,scale(humerus,upper))
   wrist=plus(elbow,scale(radius,lower))
 }
 // Carry the local axis through horizontal elevation before applying
 // external humeral rotation. Projecting a fixed world axis at ninety
 // degrees makes the shoulder invert as the arm lifts.
 const yAxis=unit(minus(shoulder,elbow))
 const swingX=minus([1,0,0],scale(plus([0,1,0],yAxis),yAxis[0]/max(.001,1+yAxis[1])))
 const twist=s*((cue?0.673*cue.turn:0)+1.09*brush+1.26*a+.258*h+.38*steer+.16*rollOut*(1-close))
 const ref=plus(scale(swingX,cos(twist)),scale(cross(swingX,yAxis),-sin(twist)))
 let foldOut=rollOut*(1-close)
 let saluteTurn=smooth(.332,.935,a)
 let wristRef=[1-.81*saluteTurn,s*(.94*saluteTurn+1.46*foldOut),s*(.19*saluteTurn+.06*close)]
 let dialNormal
 if(cue){
   // The centre of the lens is offset toward the radial edge.
   // Rotate the hand back just enough for the dial to face her eyes.
   const angle=cue.turn*(-0.232+.177*cue.roll)
   dialNormal=unit(plus(scale(cue.dorsal,cos(angle)),scale(cross(cue.hand,cue.dorsal),sin(angle))))
   wristRef=blend(wristRef,dialNormal,cue.active)
 }
 if(contactFrame)wristRef=unit(blend(wristRef,contactFrame.slice(0,3),smooth(.52,1.,close)))
 if(brush)wristRef=unit(blend(wristRef,dorsal,smooth(0,1.,brush)))
 if(steer){
   const fore=unit(minus(elbow,wrist))
   // Parallel transport the dorsal direction via the humerus to
   // avoid flipping the forearm as it comes level with the floor.
   const carried=minus(ref,scale(plus(yAxis,fore),dot(fore,ref)/max(.001,1+dot(yAxis,fore))))
   wristRef=unit(blend(wristRef,carried,steer))
 }
 // The socket rides on the rib cage. Parallel-transport the
 // clavicle axis into the arm frame before the humerus twists.
 const lateral=bones[1].slice(0,3)
 const capAxis=minus(lateral,scale(plus(up,yAxis),dot(lateral,yAxis)/max(.001,1+dot(up,yAxis))))
 bones[b+18]=along(S,E,shoulder,elbow,capAxis)
 // The outer yoke rides with the shoulder blade. The shoulder takes
 // the rest of the arc, so it need not shear a cuff around a fixed
 // armhole when reaching above the head.
 const capFrame=bones[b+18],axisY=capFrame.slice(4,7)
 const align=min(1,max(-1,dot(axisY,up)))
 const arc=Math.acos(align)
 const joint=smooth(.05,1.384,arc)
 // As the inner edge presses against the chest, the sleeve
 // slides further over the shoulder while the fitted collar stays put.
 const forward=-dot(axisY,ahead)/max(.23,sin(arc))
 const slide=smooth(.19,.78,forward)*smooth(.836,1.777,arc)
 const angle=.322*max(0,arc-.124)+.113*smooth(1.63,2.67,arc)
           +slide*.318*max(0,arc-.16)+.101*smooth(2.04,2.71,arc)
 const tangent=unit(minus(axisY,scale(up,align)))
 const lift=plus(scale(up,cos(angle)),scale(tangent,sin(angle)))
 const sweepAxis=minus(lateral,scale(plus(up,lift),dot(lateral,lift)/(1+dot(up,lift))))
 const transport=minus(lateral,scale(plus(up,axisY),dot(lateral,axisY)/max(.00001,1+align)))
 const endX=capFrame.slice(0,3)
 const swivel=Math.atan2(dot(cross(transport,endX),axisY),dot(transport,endX))
 const spin=swivel*smooth(.18,1.17,arc)
 const left=plus(scale(sweepAxis,cos(spin)),scale(cross(lift,sweepAxis),sin(spin)))
 const origin=blend(point(bones[1],S),shoulder,joint)
 bones[48+j]=mult(frame(left,lift,cross(left,lift),origin),T(scale(S,-1)))
 bones[b]=along(S,E,shoulder,elbow,ref)
 // In repose the third metacarpal follows the radius into a soft
 // wrist extension. Release the hand before an intentional gesture.
 const loose=(relaxed||walking)?(1.-smooth(.023,.565,max(a,h,brush,.641*steer,legDrag))):0.
 const release=loose*settle
 const rest=neutral?-.27:relaxed?-.102-(s<0?0.118:0.065)*settle:walking?-.149-.075*s*sin(phase-.452):.16
 const drape=s>0?atEase*loose:0
 const restRoll=atEase*loose*(s>0?0.085:.048)
 const carryHand=walking&&!eva?(original?smooth(-.5,.978,-s*cos(phase-.702-.063*s)):smooth(.061,.567,gait.lower)):0.
 const handSwing=original?s*cos(phase-.651)*.322-.126-.1*carryHand:walking?-gait.lower-gait.hand:0
 let hand=combine(T(wrist),rz(-s*(rest+(walking?.021:eva?0.:-.005+.003*s)*loose+1.61*a)),rx((walking?handSwing:relaxed?-.097-.021*settle+0.102*drape-(eva?.0:.009+(.094-.037*s)*settle)*loose:-.19)-.23*a-1.48*h),ry(-s*((relaxed?.12+.481*settle+restRoll-(.395+.026*s)*release:walking?.418+.084*s*cos(phase-.69):.31)-1.86*h+.44*a)),T(scale(palm,-1)))
 if(cue){
   const direction=unit(plus(cue.hand,[0.,-.079*cue.turn+.037*cue.roll,-.033*cue.turn]))
   const knuckles=unit(blend(hand.slice(0,3),dialNormal,cue.active))
   const swing=unit(blend(scale(hand.slice(4,7),-1),direction,cue.active))
   hand=combine(T(wrist),basis(wrist,plus(wrist,swing),knuckles),T(scale(palm,-1)))
 }
 if(mode===2&&s>0){
   let handLine=unit(minus(blockedWrist,blockedElbow))
   let temple=point(bones[2],[6.87,164.67,10.86])
   let reach=unit(blend(handLine,unit(minus(temple,blockedWrist)),smooth(.56,1,a)))
   let bias=blend([.052,0,.091],[0,0,0],smooth(.04,.49,a))
   hand=combine(T(wrist),basis(wrist,plus(wrist,plus(reach,bias)),wristRef),ry(-.117*(1-a)),T(scale(palm,-1)))
 }
 if(mode===4){
   let dir=unit(minus(blockedWrist,blockedElbow))
   let tip=unit(plus(unit(minus(ankle,knee)),[.125*s,0,.138]))
   // Keep the hand close to the forearm when the fingers release.
   // Transfer the last few degrees of the swing to the grip frame.
   const carry=mix(.594,.274,smooth(3.28,4.466,t))
   let axis=unit(blend(dir,tip,carry*close))
   let outside=[1,1.55*foldOut*s,-.169*s+.17*close*s]
   hand=combine(T(wrist),basis(wrist,plus(wrist,axis),outside),ry(s*(-0.295*close-.075)),T(scale(palm,-1)))
   if(contactFrame){
     let catchTime=smooth(.54,1.,close)
     let normal=unit(blend(hand.slice(0,3),contactFrame.slice(0,3),catchTime))
     let up=unit(blend(hand.slice(4,7),contactFrame.slice(4,7),catchTime))
     hand=combine(T(wrist),basis(wrist,minus(wrist,up),normal),T(scale(palm,-1)))
   }
 }
 if(brush){
   const fore=unit(minus(blockedWrist,blockedElbow))
   const open=unit(blend(fore,fingerLine,scoop))
   let axis=unit(blend(scale(hand.slice(4,7),-1),open,smooth(0,.491,brush)))
   // Carry the existing twist out of rest. Switching straight to the
   // combing frame at a nonzero brush used to snap both wrist and cuff.
   const fold=smooth(0,.19,brush)
   const combing=mult(basis(wrist,plus(wrist,axis),wristRef),ry(-.131*(1.-brush)))
   const across=blend(hand.slice(0,3),combing.slice(0,3),fold)
   hand=combine(T(wrist),basis(wrist,plus(wrist,axis),across),T(scale(palm,-1)))
 }
 if(walking){
   const fall=unit(minus(wrist,elbow))
   const hang=scale(hand.slice(4,7),-1)
   const direction=unit(blend(hang,fall,original?.641:runway?.225:.392))
   const turn=-s*(.329+.111*s*cos(phase-.87)+(runway?.092+.041*s*sin(phase-.74):0))
   hand=combine(T(wrist),basis(wrist,plus(wrist,direction),[1,0,0]),ry(turn),T(scale(palm,-1)))
 }
 if(gain){
   // The model's wrist swing is independent of elbow rotation. Begin
   // from the authored palm above, so the forearm cannot rotate it twice.
   const axes=[0,4,8].map(i=>gestureTurn(gesture,arcStart+9,hand.slice(i,i+3),gain))
   hand=mult(frame(...axes,wrist),T(scale(palm,-1)))
 }
 if(steer>0){
   // Preserve the animated palm when picking up a hand. Carry its
   // long axis into the reach, then blend the remaining pronation
   // around that axis. Even a fractional input has a continuous
   // rotation at the wrist.
   const line=unit(minus(wrist,elbow))
   const dorsal=unit(plus(line,plus(scale(up,-.104),scale(ahead,.141))))
   const start=hand.slice(4,7)
   const axis=unit(blend(start,scale(dorsal,-1),steer))
   const carry=(x,a)=>unit(minus(x,scale(plus(axis,a),dot(x,axis)/max(.0001,1+dot(a,axis)))))
   const from=carry(hand.slice(0,3),start)
   const aim=mult(basis(wrist,plus(wrist,dorsal),wristRef),ry(-s*.202))
   const to=carry(aim.slice(0,3),aim.slice(4,7))
   const angle=Math.atan2(dot(axis,cross(from,to)),dot(from,to))*steer
   const x=plus(scale(from,cos(angle)),scale(cross(axis,from),sin(angle)))
   hand=mult(frame(x,axis,cross(x,axis),wrist),T(scale(palm,-1)))
 }
 // Pronation belongs to the radius and ulna. Transfer the dorsal
 // direction parallel to the hand's swing, then carry the long axis
 // of the gauntlet with it. The elbow pass feathers out this twist.
 const long=unit(minus(elbow,wrist))
 const handUp=hand.slice(4,7),knuckles=hand.slice(0,3)
 const transported=minus(knuckles,scale(plus(handUp,long),dot(knuckles,long)/max(.01,1+dot(handUp,long))))
 const foreBase=basis(elbow,wrist,wristRef).slice(0,3)
 wristRef=unit(blend(foreBase,transported,.817))
 bones[b+1]=along(E,W,elbow,wrist,wristRef)
 bones[b+2]=hand
 // Fitted pad contacts in hand coordinates. The first three angles
 // flex each finger, the last two converge and turn the knuckles so
 // the pads tuck against the palm and the thumb can reach across.
 const angleSet=eva?[
   [1.004146,1.568059,0.959636,0.021357,-0.134111],
   [1.015876,1.562553,0.931954,-0.030625,-0.07461],
   [1.016007,1.481166,0.956568,-0.111152,-0.058326],
   [0.908167,1.419231,0.957726,-0.26208,0.001868]
 ]:[
   [1.057766,1.649853,1.007981,0.09884,-0.093477],
   [0.945283,1.694882,0.99014,0.09679,0.075727],
   [0.970733,1.594823,1.022275,0.01968,0.157081],
   [0.933651,1.431918,0.99571,-0.187947,0.28226]
 ]
 // Pad-to-pad grip in palm space. The EVA fingertip is thicker, so it
 // reaches the thumb at a smaller index angle. Spare fingers rest in
 // a descending arc without folding into the palm.
 const fine=pinch>0?[
   eva?[.677593,.850512,.311976,-.018010,-.054384]:[.696454,.848261,.310502,-.018617,-.053984],
   [.162,.241,.111,.006,.013],
   [.218,.341,.149,.021,.038],
   [.25,.392,.162,.055,.091]
 ]:null
 for(let i=0;i<4;i++){
 const fold=poses?amount(poses[i])*canFold:fist
 const opening=poses?open(poses[i]):spread
 const closeIn=smooth(.57,1.,fold)
 let y=72.93-[.12,0,-.37,-1.1][i],l=[7.78,8.32,7.67,6.19][i],z=5.59-i*1.96,M=hand
 for(let j=0;j<3;j++){
 let fall=-[.095,.126,.133][j]*a+((relaxed?.089-.022*settle:walking?.132+.042*s*cos(phase-.831):.16)+.034*i+.024*breath)*(1-a)*(1-.74*h)*(1-.73*close)+[.001,.019,.044,.139][i]*close
 if(relaxed||walking){
   // The little and ring fingers close first. Most of the curl happens
   // at the middle joint, with a smaller response at the last knuckle.
   const arc=[-.06,-.019,.008,.018][i]+[.004,-.002,.004,.003][i]*s
   // Exact thirds keep the fingertips continuous across the live loop.
   const rest=arc+sin(phase*(2/3)-.518*i+s)*.011
   const timing=sin(phase*.5-i*.638)*.038+[.017,.026,.075,.126][i]
   fall+=((1.-h)*rest+[.011,1.,.62][j]*h*timing)*(1.-a)+[-.021,.066,-.044][j]*(1.-h)*(1.-a)
 }
 if(loose){
   // Progressive digital cascade from the index to the little finger.
   // Flexion peaks at the PIP joint, then eases towards the nail.
   const curl=[.123,.144,.148,.119][i]+.007*s+.011*sin(.5*phase-i*.84+.66*s)
   if(carryHand>0)fall-=loose*carryHand*.088*[1.,.762,.516,.28][i]*[1.,1.34,.61][j]
   fall+=loose*(runway?.63:walking?.76:eva?.728:1.-.399*settle)*curl*[.755,1.536,.579][j]
 }
 if(cue){
   const flex=[.257,.314,.386,.453][i]+.102*cue.roll+.025*sin(PI*t+i*.84)
   fall=mix(fall,flex*[.61,1.224,.641][j],cue.turn)
 }
 if(contactFrame)fall+=close*( [.016,-.0125,-.0007,.082][i]-.011-.0065*breath )+smooth(.591,.995,close)*[.18,1.,.64][j]*(eva?[.98399,.92051,.63696,.02155]:[.94181,.92513,.72,.10843])[i]
 if(brush){
   const cup=[0,.022,.119,.231][i]*[.24,1.36,.77][j]
   const wrap=[.121,.147,.214,.292][i]*[.13,1.32,.81][j]
   fall=mix(fall,.007+mix(wrap,cup,scoop)+(-.036+.036*j)*scoop,brush)
 }
 // Curl at the middle hinge precedes flexion at the fingertip.
 const flex=fold+fold*(1.-fold)*([-.171,.387,-.139][j]+(i-1.5)*.142)
 const openAngle=[-.096,-.153,-.047][j]+.0115*i
 // In repose, the middle joint leads. The last knuckle relaxes
 // as the fingertip turns under the pad.
 const ease=release*([.002,-.038,-.052,-.105][i]*[1.12,.98,.369][j]+[.01,.059,-.112][j]
                      +[.002,.002,-.003,-.005][i]*s)
                    +atEase*loose*[0.061,0.121,0.137,0.165][i]*[.36,1.,.621][j]
 let angle=mix(mix(fall+ease+(j==0?.13*h:0),angleSet[i][j],flex),openAngle,opening)
 const fan=(i-1.5)*(h*.059-brush*.015)+(j===0?loose*([.032,.016,-.002,-.034][i]*(1.+.42*settle)+release*[.024,.019,.019,.012][i]):0)
 let yaw=mix(mix(fan,j===0?mix([.028,.01,-.011,-.033][i],angleSet[i][3],closeIn):0,fold),j===0?[-.052,-.014,.028,.097][i]:0,opening)
 let turn=j===0?s*angleSet[i][4]*closeIn:0
 if(fine){
   const p=pinch+pinch*(1-pinch)*[.123,.263,-.201][j]
   angle=mix(angle,fine[i][j],p)
   yaw=mix(yaw,j===0?fine[i][3]:0,p)
   turn=mix(turn,j===0?s*fine[i][4]:0,p)
 }
 M=mult(M,around([s*(23-.32*j-.18*j*j),y,z],rz(-s*angle),rx(yaw),ry(turn)))
 bones[b+3+i*3+j]=M
 y-=l*[.44,.31,.25][j]
 }
 }
 bones[b+17]=mult(hand,T([0,-5.42,0]))
 // Abduct on approach, oppose over the closing index finger, then
 // turn the thumb pad over the middle phalanx.
 {
 const u=fist,opp=smooth(.184,1,u),lift=u*(1.-u)*4.
 const bend=eva?[-1.050546,-0.50457,-0.272185,0.634731,0.354574]:[-1.194319,-0.491202,-0.058688,0.84888,0.136706]
 let yaw=bend[0]*opp-.178*lift+.071*spread
 // The thumb web clears the raised index knuckle while the pilot
 // rolls her wrist over to read the dial.
 const web=cue&&!eva?.023*cue.turn:0
 let roll=mix((contactFrame?-.246:-.45)*close-.16*h+.037*brush-(eva?.014:.024)*loose+.081*release-web,bend[1],opp)-(eva?.275:.338)*lift-.15*spread
     -(eva?0:.009)*opp*(1.-smooth(.954,1.,u))
 // The thumb can stay extended beside a closing index. Abduct as their
 // angles diverge, keeping the hinge continuous for whole-hand edits.
 if(poses){
   const apart=smooth(0,.129,poses[0]-poses[4])
   roll-=.466*smooth(.393,.892,poses[0])*smooth(.61,.294,poses[4])*apart*canFold
 }
 let turn=mix((contactFrame?(eva?.07729:.52268):.147)*close-.082*a+.081*release,bend[2],u)-.413*lift+.093*spread
 let inter=mix(.075+.17*h,bend[3],opp)-0.291*lift-.05*spread
 let hinge=mix(-.081-(contactFrame?.102*close:0),bend[4],u)-0.176*lift+.057*spread
 if(fine){
   const lead=pinch*(1.-pinch)
   // Advance the two pads into the soft surface by about 0.5 mm
   // each. The opposed EVA shell has a shorter compression range.
   yaw=mix(yaw,eva?-1.18162:-1.181968,pinch+.252*lead)
   roll=mix(roll,eva?-.642421:-.639275,pinch+.31*lead)
   turn=mix(turn,.01283,pinch)-.31*lead
   inter=mix(inter,eva?.176388:.173734,pinch-.232*lead)
   hinge=mix(hinge,.17802,pinch)
 }
 const pad=opp+(1.-opp)*pinch
 bones[b+15]=mult(hand,around([s*22.04,77.82,4.89],ry(s*yaw),rx(roll),rz(s*turn)))
 bones[b+16]=mult(bones[b+15],around([s*21.27,73.43,7],rx(inter*pad),rz(s*hinge),rx(inter*(1-pad))))
 }
 }
 // The direct take intentionally has no IK or boot corrections. The
 // viewer also offers its original 30-joint skeleton in canonical metres.
 if(raw){
   applySomaPose(t,eva,bones)
   sole[0]=sole[1]=0
 }
 if(mode==4&&!expression.stable){
 // Rotate around the animated centre of mass, including user posing.
 const body=combine(T([0,96,0]),freeFlight(t,eva),T(scale(balanceCentre(bones,eva),-1)))
 for(let i=0;i<63;i++)bones[i]=mult(body,bones[i])
 }
 let k=mode==3?beat(1.28,2.66,5.64,6.71):0
 // The EVA collar limits her nod, and the padded palm sits higher.
 // Raise the instrument with her arm and leave room for the near ring.
 const height=134+breath*1.43+(eva&&mode===3?3.02:0)
 let ball=combine(T([22,height,36]),ID.map((e,i)=>i==15?1:e*k))
 for(let i=0;i<4;i++)bones[55+i]=combine(ball,ry((i+1)*t*.79+part("orbit")),rx(t*1.57+i*1.54+part("orbit")*.4),rz(.53*i+t))
 // Restore ground height after the solve, before camera and hair sampling.
 const lift=(mode===4&&!expression.stable)?.5*shankRise:shankRise
 for(let i=0;i<63;i++){const B=bones[i].slice();B[13]+=lift;bones[i]=B}
 // Keep these small adjustments on the face. In particular, the jaw
 // contributes to the cervical solve above. Only add the extra breath
 // where there is room, tapering to zero before the neck starts braking.
 const detail=idle?facialAccents(mode,(presence.clock??time)%idleSpan,presence):facialAccents(mode,t)
 if(idle&&live<1){
   const clip=facialAccents(mode,t)
   for(const key in detail)detail[key]=mix(clip[key],detail[key],live)
 }
 if(runway){
   // A held look with one soft, asymmetric acknowledgment over six
   // cycles. Avoid performing the same expression on every footfall.
   const notice=beat(4.57,5.16,5.51,6.44)
   detail.smile+=.047+.095*notice
   detail.asym-=.062+.111*notice
   detail.upper+=.047+.019*notice
   detail.lower+=.014
   detail.x+=.82*notice
 }
 if(prank){
   const {side,weight,brow,cheek,laugh,catchLight,warm}=prank
   detail.brow+=.342*brow+.089*cheek+.144*catchLight
   detail.squeeze+=.274*cheek+.045*laugh+.118*warm
   detail.upper-=.039*cheek+.024*brow
   detail.lower+=.016*cheek
   detail.asym+=side*(.37*brow-.765*cheek+.121*laugh-.247*warm)
   detail.furrow+=.273*cheek
   detail.smile*=1-weight
 }
 smile=max(-.75,min(1,corners+detail.smile))
 const jaw=max(0,min(1,opening+detail.jaw*smooth(0,.076,reach-brake-tilt)))
 const squeeze=max(-.48,min(1,press+detail.squeeze))
 const liftBrow=mode===0||neutral?.59:mode===1?.384:.172
 const brow=layer("brow",act?.brow??(look*liftBrow+show*.434-.225*answer))+detail.brow+part("brow")+(expression.brow||0)
 const features=[jaw,squeeze,layer("furrow",act?.furrow||0)+detail.furrow+(expression.frown||0),layer("asym",act?.asym??uneven)+detail.asym]
 const x=part("gazeX"),y=part("gazeY")
 const drift=mode===0||neutral||act
 let az=(act?.gazeX??(gaze*(3+scanning*7)+show*7+salute*4))+x+(drift?sin(t*(5.5*PI))*.24:0)
 let el=(act?.gazeY??(1.63*breath+show*10+listening*4.36-returnLook*3.02))+y+gazeDrop*58+(drift?.17*sin(t*(4*PI)):0)
 // Match the eye shader's optical radius. Project the centre of the
 // round instrument into each eye's basis, independent of the camera.
 let fixation=[0,0]
 if(check&&check.read>0){
   const target=point(bones[26],eva?[25.452,97.878,3.411]:[24.615,95.322,3.503])
   const view=minus(target,point(bones[2],[0,160.91,7.76]))
   const offset=[0,4,8].map(i=>dot(view,bones[2].slice(i,i+3)))
   const gain=36*1.78/max(19,offset[2])
   const aimX=gain*offset[0],aimY=-gain*offset[1]-1.251
   fixation=[check.read,3.01*gain]
   az=mix(az,x+aimX-.877*check.roll,check.read)
   el=mix(el,y+aimY,check.read)
 }
 // Orrery. She first finds the hub, then the lamp on the inner ring.
 // The second glance catches the brighter lamp crossing the upper arc.
 // Use each lamp's posed position, including a turn made by hand. This
 // keeps the two visual axes on the same object when the camera moves.
 if(mode===3){
   const read=beat(1.17,1.572,5.88,6.42)
   if(read>0){
     const inner=beat(2.243,2.325,3.371,3.502)
     const outer=beat(4.541,4.646,5.107,5.225)
     const center=bones[55].slice(12,15)
     let target=center
     if(inner>0)target=blend(center,point(bones[56],[0,0,3.6]),inner)
     if(outer>0)target=blend(center,point(bones[57],[0,0,5.21]),outer)
     const h=bones[2],line=minus(target,point(h,[0,161.032,6.321]))
     const project=i=>dot(line,h.slice(i,i+3))
     const gain=64.08/max(19,project(8))
     fixation=[read,3.008*gain]
     az=mix(az,x+gain*project(0),read)
     el=mix(el,y-gain*project(4)-1.251,read)
   }
 }
 // Keep the original gaze level as the chin comes up. A fixation
 // takes over below when she notices the camera.
 el+=4.66*atEase
 const poseX=max(-17,min(17,(idle?mix(az,idle.gazeX+x,live):az)+detail.x))
 // When a dragged lamp dips below the hub, the lid follows the
 // extra downward rotation. Keep the ordinary expression range elsewhere.
 const gazeFloor=13+5.5*smooth(.51,.89,k)
 const poseY=max(-10,min(gazeFloor,(idle?mix(el,idle.gazeY+y+gazeDrop*58,live):el)+detail.y))
 // Resting tension is separate from a blink. Let the upper lid settle
 // over the iris and support it with the lower margin, retaining the
 // full horizontal extent and the original location of both corners.
 // Lift briefly on recognition. The cheek rises later with the smile.
 const lids=neutral||mode===0||check
 const greet=layer('recognition',0)
 const upperRest=max(0,(lids?.109-.052*greet+.005*breath:act?0:.061)+detail.upper)
 const lowerRest=max(0,(lids?.048-.009*greet+.026*max(0,smile):act?0:.024)+detail.lower)
 const result={sole,breathing:breath,features,act,eye:point(bones[2],[3.01,160.91,7.76]),focus:point(bones[2],[0,160.5,5]),body:point(bones[1],[0,126,0]),bones:bones.flat(),pose:[blink,poseX,poseY,smile],brow,k}
 // The lens replaces just the autonomous part of the eye rotation.
 result.lidRest=[upperRest,lowerRest]
 result.fixation=fixation
 if(!raw&&(pressing[0]||pressing[1])){
   const off=[0,0,0,0,0,0,0,0]
   result.padContacts=[...(pressing[0]?fingerContact(bones,3,-1,eva):off),
                     ...(pressing[1]?fingerContact(bones,25,1,eva):off)]
 }
 // The same speed transports the floor under the support polygon.
 result.gaitSpeed=raw?somaTakes[+eva].gaitSpeed:walking?gaitCadence*last.distance:0
 result.gaitSupport=walking?last.plant:0
 // Reserve the full range of the drag even at a mechanically limited gaze.
 if(prank)result.wink=prank.side*prank.wink
 if(idle){
   const regard=prank?.attend??0
   result.attention={weight:live*mix(idle.attend,1,regard)*(1-reachEar),
     gazeX:poseX-x,gazeY:poseY-y,offsetX:(idle.offsetX+detail.x)*(1-regard)+(prank?.glance??0),
     offsetY:(idle.offsetY+detail.y)*(1-regard)}
 }
 if(grooming){
    result.pose[1]=mix(poseX,x-5.73*listening+5.01*returnLook,reachEar)
    result.pose[2]=mix(poseY,y+3.64*listening-1.24*returnLook,reachEar)
    if(result.attention){result.attention.gazeX=result.pose[1]-x;result.attention.gazeY=result.pose[2]-y}
 }
 return result
}

// Signed quaternions sampled from the momentum solve in lab9/flight.py.
// The loop ends on -q, so samples beyond either end change sign.
const flightPath=[[[0,0,0,1],
 [0.00350016,-0.00131547,0.0000826,0.99999301],
 [0.00700011,-0.00263065,0.00015689,0.99997203],
 [0.01049984,-0.0039455,0.00022286,0.99993707],
 [0.01399932,-0.00525998,0.00028049,0.99988813],
 [0.01749853,-0.00657405,0.00032978,0.99982522],
 [0.02099745,-0.0078877,0.00037073,0.99974835],
 [0.02449606,-0.00920087,0.00040332,0.9996575],
 [0.02799434,-0.01051353,0.00042755,0.9995527],
 [0.03149226,-0.01182565,0.00044342,0.99943394],
 [0.03498981,-0.01313719,0.00045091,0.99930122],
 [0.03849797,-0.01443336,0.00045057,0.99915433],
 [0.04203962,-0.01568521,0.00044376,0.99899272],
 [0.04561581,-0.01689473,0.00043083,0.99881609],
 [0.04922667,-0.01806537,0.00041209,0.99862416],
 [0.05287196,-0.01920135,0.00038778,0.9984166],
 [0.05655132,-0.02030698,0.00035812,0.99819309],
 [0.06026413,-0.02138534,0.00032333,0.9979533],
 [0.06400959,-0.02243891,0.00028367,0.99769694],
 [0.06778682,-0.0234687,0.00023946,0.99742374],
 [0.0715947,-0.02447226,0.00019129,0.99713353],
 [0.0754321,-0.02544639,0.00013985,0.99682619],
 [0.07929795,-0.02638286,0.00008615,0.99650177],
 [0.08319124,-0.02727035,0.00003153,0.9961604],
 [0.08711121,-0.02810073,-0.00002285,0.99580218],
 [0.09105784,-0.02887399,-0.00007652,0.99542692],
 [0.09503119,-0.02959154,-0.00012915,0.99503437],
 [0.0990311,-0.03025585,-0.0001806,0.99462425],
 [0.10305729,-0.03087017,-0.00023085,0.99419625],
 [0.1071094,-0.03143736,-0.00027988,0.99375006],
 [0.11118702,-0.0319587,-0.00032743,0.99328545],
 [0.11528973,-0.03243516,-0.00037323,0.99280214],
 [0.11941715,-0.03286788,-0.00041707,0.99229989],
 [0.12356893,-0.03325811,-0.00045878,0.99177841],
 [0.12774475,-0.03360739,-0.00049827,0.9912374],
 [0.13194428,-0.03391859,-0.00053567,0.99067651],
 [0.13616721,-0.03419484,-0.00057116,0.99009539],
 [0.14041334,-0.03443944,-0.00060508,0.98949363],
 [0.14468259,-0.03465585,-0.00063785,0.98887083],
 [0.14897484,-0.03484694,-0.00066993,0.98822656],
 [0.15328951,-0.03501089,-0.00070102,0.98756067],
 [0.15762135,-0.03510299,-0.00072243,0.98687525],
 [0.16196869,-0.0351133,-0.00073134,0.98617071],
 [0.16633146,-0.03504767,-0.00072792,0.98544659],
 [0.17070953,-0.03491187,-0.00071242,0.98470245],
 [0.17510262,-0.03471235,-0.00068522,0.98393783],
 [0.17951037,-0.03445577,-0.00064683,0.98315228],
 [0.18393234,-0.03414752,-0.00059762,0.9823454],
 [0.18836796,-0.03379136,-0.00053777,0.98151687],
 [0.19281661,-0.03339099,-0.00046748,0.98066639],
 [0.19727763,-0.03295091,-0.0003871,0.97979366],
 [0.2017503,-0.03247596,-0.00029705,0.97889838],
 [0.20623384,-0.03197038,-0.00019776,0.9779803],
 [0.21072732,-0.03143723,-0.0000895,0.97703925],
 [0.21522978,-0.03087939,0.00002743,0.9760751],
 [0.21974029,-0.03029935,0.00015274,0.97508776],
 [0.22425792,-0.02969943,0.0002861,0.97407713],
 [0.22878153,-0.02908523,0.00042623,0.9730431],
 [0.23331047,-0.0284624,0.00057163,0.97198549],
 [0.23784451,-0.02783406,0.00072139,0.97090408],
 [0.24238366,-0.02720312,0.00087444,0.96979863],
 [0.24692803,-0.0265725,0.00102954,0.96866888],
 [0.25147723,-0.0259445,0.00118567,0.96751469],
 [0.25602976,-0.02531982,0.00134256,0.96633631],
 [0.26058389,-0.02469851,0.00150001,0.96513407],
 [0.26513754,-0.02407791,0.00165768,0.9639085],
 [0.269689,-0.02345621,0.00181574,0.96266004],
 [0.27423661,-0.02283231,0.00197451,0.96138914],
 [0.27877843,-0.0222059,0.00213435,0.96009631],
 [0.28331254,-0.02157659,0.00229566,0.95878214],
 [0.28783709,-0.02094463,0.00245879,0.95744717],
 [0.29235037,-0.02031084,0.00262405,0.95609197],
 [0.29685069,-0.01967625,0.00279175,0.95471709],
 [0.30133644,-0.01904272,0.00296208,0.95332311],
 [0.30580609,-0.01841226,0.00313527,0.9519106],
 [0.31025904,-0.01778454,0.00331231,0.95047991],
 [0.31469483,-0.01716104,0.00349335,0.94903133],
 [0.31911275,-0.01654377,0.00367832,0.94756521],
 [0.32352821,-0.01593086,0.00386867,0.9460765],
 [0.32800613,-0.01531771,0.00406733,0.94454264],
 [0.33255019,-0.01469908,0.00427696,0.9429613],
 [0.33715655,-0.01406711,0.00450139,0.94133273],
 [0.34181993,-0.01342548,0.00473909,0.93965761],
 [0.34653322,-0.01279977,0.00497689,0.93793716],
 [0.3512944,-0.01218658,0.00521454,0.93617121],
 [0.35610197,-0.01158202,0.0054522,0.93435942],
 [0.36095476,-0.01098372,0.00568928,0.93250129],
 [0.36585151,-0.01038981,0.00592504,0.93059638],
 [0.37079064,-0.00979989,0.00615843,0.92864436],
 [0.37577035,-0.00921417,0.0063883,0.92664499],
 [0.38078588,-0.00861843,0.00662329,0.92459935],
 [0.38583112,-0.00799321,0.00687683,0.92250917],
 [0.39097116,-0.0073544,0.00714543,0.92034581],
 [0.39634445,-0.00675593,0.00741337,0.9180471],
 [0.40190432,-0.00620122,0.0076775,0.91562848],
 [0.40760001,-0.00568222,0.00793874,0.91310839],
 [0.41342767,-0.00519894,0.00819755,0.91048522],
 [0.41938399,-0.00475169,0.00845424,0.90775714],
 [0.42546608,-0.004341,0.00870895,0.90492206],
 [0.43167144,-0.00396768,0.00896165,0.90197767],
 [0.43799787,-0.00363276,0.00921216,0.89892147],
 [0.44444336,-0.0033375,0.00946016,0.89575078],
 [0.45100602,-0.00308336,0.00970521,0.89246281],
 [0.45768401,-0.00287201,0.00994676,0.88905464],
 [0.46447547,-0.00270526,0.01018417,0.88552329],
 [0.47137842,-0.00258505,0.01041675,0.88186575],
 [0.4783907,-0.00251342,0.01064376,0.878079],
 [0.48550994,-0.00249246,0.01086441,0.87416008],
 [0.49273349,-0.00252429,0.01107794,0.8701061],
 [0.50005835,-0.00261102,0.01128358,0.86591426],
 [0.50748118,-0.0027547,0.01148062,0.86158195],
 [0.51499821,-0.00295718,0.01166847,0.85710673],
 [0.52260518,-0.00322,0.01184671,0.85248643],
 [0.53029756,-0.00354487,0.01201486,0.84771904],
 [0.53807537,-0.00392708,0.01217361,0.84279967],
 [0.54595326,-0.0043423,0.01232719,0.83771369],
 [0.55392664,-0.00478886,0.01247577,0.83245823],
 [0.56198802,-0.00526765,0.01261917,0.82703233],
 [0.57012927,-0.0057793,0.01275732,0.82143561],
 [0.57834168,-0.00632416,0.01289033,0.81566828],
 [0.58661593,-0.00690222,0.01301846,0.80973121],
 [0.59494221,-0.00751313,0.01314213,0.80362591],
 [0.60331025,-0.00815615,0.01326194,0.79735459],
 [0.61170937,-0.00883015,0.01337859,0.79092015],
 [0.62012858,-0.00953365,0.01349296,0.7843262],
 [0.62855664,-0.01026482,0.01360598,0.77757704],
 [0.63698214,-0.01102158,0.01371867,0.77067767],
 [0.64539373,-0.01180283,0.01383213,0.76363362],
 [0.65377998,-0.01260664,0.01394742,0.75645111],
 [0.66212947,-0.01343,0.01406554,0.74913708],
 [0.67043093,-0.01426978,0.01418741,0.74169904],
 [0.67867337,-0.01512288,0.01431383,0.734145],
 [0.68684612,-0.01598624,0.0144455,0.72648343],
 [0.69493895,-0.01685694,0.01458291,0.7187232],
 [0.70294203,-0.0177323,0.01472638,0.71087354],
 [0.7108459,-0.01860988,0.01487601,0.70294416],
 [0.71864172,-0.01948756,0.01503166,0.69494487],
 [0.7263214,-0.02036347,0.01519293,0.68688553],
 [0.7338776,-0.0212361,0.01535913,0.67877595],
 [0.74130492,-0.02211053,0.01552718,0.67062437],
 [0.7485985,-0.02299008,0.01569426,0.66243901],
 [0.75575351,-0.02387345,0.01585883,0.6542287],
 [0.76276607,-0.02475973,0.0160189,0.64600176],
 [0.76963322,-0.02564835,0.01617205,0.63776589],
 [0.77635298,-0.02653876,0.0163155,0.62952804],
 [0.78292579,-0.02742323,0.01644862,0.6212927],
 [0.78935216,-0.02829863,0.01656869,0.6130643],
 [0.79563271,-0.02916553,0.01667099,0.60484713],
 [0.80176894,-0.03002429,0.01675002,0.59664441],
 [0.80776319,-0.03087485,0.01679941,0.58845828],
 [0.81361864,-0.0317167,0.01681175,0.58028969],
 [0.81933925,-0.03254871,0.01677841,0.57213833],
 [0.82492977,-0.0333689,0.01668932,0.56400254],
 [0.83039575,-0.03417424,0.01653278,0.5558792],
 [0.83574341,-0.03495932,0.01629621,0.54776385],
 [0.84097011,-0.03565439,0.01602933,0.53966759],
 [0.84607532,-0.03622415,0.01577218,0.53159721],
 [0.85106401,-0.03667449,0.0155325,0.52354922],
 [0.85594139,-0.03701122,0.01531974,0.51551898],
 [0.86071293,-0.03724081,0.0151449,0.50750075],
 [0.86538427,-0.037371,0.01502038,0.4994876],
 [0.8699611,-0.0374112,0.01495972,0.49147156],
 [0.87444907,-0.03737288,0.01497726,0.48344367],
 [0.87885003,-0.03730153,0.01503573,0.47539999],
 [0.88316282,-0.03724995,0.01505641,0.46734269],
 [0.8873919,-0.0372089,0.01504321,0.45926552],
 [0.89154087,-0.03717166,0.01500029,0.45116309],
 [0.89561219,-0.03713379,0.01493119,0.44303153],
 [0.89960957,-0.03709179,0.01483917,0.43486391],
 [0.90353646,-0.03704305,0.01472734,0.426653],
 [0.90739602,-0.03698565,0.01459876,0.41839145],
 [0.91119104,-0.03691815,0.01445646,0.41007187],
 [0.914924,-0.03683955,0.01430348,0.40168687],
 [0.91859695,-0.03674916,0.01414282,0.39322911],
 [0.92221157,-0.03664661,0.01397748,0.38469141],
 [0.92576912,-0.03653178,0.01381039,0.3760668],
 [0.92927044,-0.03640478,0.01364441,0.36734857],
 [0.93271591,-0.03626595,0.01348224,0.35853038],
 [0.93610548,-0.03611581,0.01332645,0.34960632],
 [0.93943864,-0.03595504,0.01317937,0.34057097],
 [0.94271976,-0.03578442,0.01304379,0.33140427],
 [0.94596757,-0.03560496,0.01292402,0.32204131],
 [0.94918064,-0.03541768,0.01282158,0.31246968],
 [0.95235463,-0.0352236,0.01273739,0.30268419],
 [0.9554846,-0.03502372,0.01267207,0.29268061],
 [0.95856502,-0.03481899,0.0126259,0.28245588],
 [0.9615898,-0.03461028,0.01259891,0.2720082],
 [0.96454404,-0.03439764,0.01258468,0.26136798],
 [0.96741389,-0.03418052,0.01257668,0.25056711],
 [0.97019434,-0.03395875,0.01257469,0.23960722],
 [0.97287991,-0.03372783,0.01258651,0.22849223],
 [0.97546537,-0.03348601,0.01261659,0.21722526],
 [0.9779458,-0.03323396,0.01266521,0.20580843],
 [0.98031625,-0.03297234,0.01273258,0.19424406],
 [0.9825643,-0.03270544,0.01281128,0.18257495],
 [0.98467257,-0.03243744,0.0129003,0.17088396],
 [0.98664048,-0.03216866,0.01299983,0.15917521],
 [0.98846798,-0.03189939,0.01310974,0.1474504],
 [0.99015503,-0.03162991,0.01322994,0.13571125],
 [0.99170161,-0.0313605,0.0133603,0.12395945],
 [0.99310773,-0.03109144,0.01350069,0.1121967],
 [0.99437341,-0.030823,0.01365098,0.1004247],
 [0.9954987,-0.03055545,0.01381103,0.08864513],
 [0.99648367,-0.03028906,0.01398071,0.07685969],
 [0.9973284,-0.03002409,0.01415986,0.06507003],
 [0.99803301,-0.02976079,0.01434833,0.05327785],
 [0.99859762,-0.02949943,0.01454596,0.04148479],
 [0.99902238,-0.02924025,0.01475259,0.02969253],
 [0.99930746,-0.0289835,0.01496806,0.01790272],
 [0.99945305,-0.02872943,0.01519218,0.00611701],
 [0.99945935,-0.02847827,0.01542479,-0.00566297],
 [0.99932659,-0.02823025,0.0156657,-0.01743558],
 [0.99905502,-0.02798561,0.01591473,-0.0291992],
 [0.9986449,-0.02774458,0.01617168,-0.04095219],
 [0.99809651,-0.02750736,0.01643637,-0.05269296],
 [0.99741016,-0.02727419,0.01670859,-0.06441989],
 [0.99658616,-0.02704526,0.01698814,-0.0761314],
 [0.99562485,-0.0268208,0.01727481,-0.08782588],
 [0.99452659,-0.02660099,0.01756841,-0.09950176],
 [0.99329175,-0.02638604,0.01786871,-0.11115746],
 [0.99192073,-0.02617614,0.0181755,-0.12279143],
 [0.99041392,-0.02597148,0.01848856,-0.1344021],
 [0.98877176,-0.02577224,0.01880767,-0.14598793],
 [0.98699468,-0.02557859,0.0191326,-0.15754737],
 [0.98508316,-0.02539072,0.01946313,-0.1690789],
 [0.98303765,-0.02520877,0.01979902,-0.18058099],
 [0.98085866,-0.02503293,0.02014004,-0.19205214],
 [0.97854669,-0.02486334,0.02048595,-0.20349084],
 [0.97610226,-0.02470016,0.02083652,-0.21489559],
 [0.97352592,-0.02454353,0.02119151,-0.22626491],
 [0.97081823,-0.02439359,0.02155067,-0.23759733],
 [0.96797974,-0.02425049,0.02191376,-0.24889138],
 [0.96501106,-0.02411434,0.02228054,-0.2601456],
 [0.96191278,-0.02398527,0.02265075,-0.27135855],
 [0.95868551,-0.02386341,0.02302414,-0.28252879],
 [0.95532989,-0.02374886,0.02340047,-0.2936549],
 [0.95184658,-0.02364174,0.02377948,-0.30473546],
 [0.94823621,-0.02354215,0.02416092,-0.31576906],
 [0.94449949,-0.02345018,0.02454453,-0.32675431],
 [0.94063708,-0.02336593,0.02493006,-0.33768982],
 [0.9366497,-0.02328949,0.02531725,-0.34857421],
 [0.93253806,-0.02322093,0.02570585,-0.35940613],
 [0.9283029,-0.02316034,0.02609559,-0.37018421],
 [0.92394495,-0.02310778,0.02648621,-0.38090712],
 [0.91946499,-0.02306333,0.02687746,-0.39157352],
 [0.91486377,-0.02302703,0.02726908,-0.40218208],
 [0.91014209,-0.02299894,0.02766081,-0.41273151],
 [0.90530075,-0.02297911,0.02805238,-0.42322049],
 [0.90034055,-0.0229676,0.02844355,-0.43364773],
 [0.89526231,-0.02296442,0.02883404,-0.44401196],
 [0.89006689,-0.02296962,0.0292236,-0.45431192],
 [0.88475511,-0.02298323,0.02961197,-0.46454633],
 [0.87932785,-0.02300527,0.02999889,-0.47471397],
 [0.87378598,-0.02303575,0.03038411,-0.48481359],
 [0.86813039,-0.02307469,0.03076736,-0.49484398],
 [0.86236196,-0.02312209,0.03114839,-0.50480391],
 [0.85648162,-0.02317796,0.03152695,-0.5146922],
 [0.85049029,-0.02324229,0.03190277,-0.52450766],
 [0.84438889,-0.02331508,0.03227561,-0.5342491],
 [0.83817837,-0.0233963,0.03264521,-0.54391537],
 [0.83185969,-0.02348595,0.03301132,-0.55350531],
 [0.82543381,-0.02358399,0.0333737,-0.56301778],
 [0.81890172,-0.02369041,0.03373208,-0.57245165],
 [0.81226439,-0.02380516,0.03408623,-0.58180581],
 [0.80552284,-0.02392821,0.03443591,-0.59107915],
 [0.79867808,-0.02405951,0.03478085,-0.60027057],
 [0.79173112,-0.02419902,0.03512083,-0.609379],
 [0.78468299,-0.02434669,0.03545561,-0.61840338],
 [0.77753475,-0.02450245,0.03578494,-0.62734263],
 [0.77028744,-0.02466625,0.0361086,-0.63619573],
 [0.76294213,-0.02483802,0.03642634,-0.64496163],
 [0.75549896,-0.02501603,0.0367326,-0.65364076],
 [0.74795683,-0.02519581,0.03701495,-0.66223534],
 [0.74032419,-0.02537669,0.03727331,-0.67073603],
 [0.73263334,-0.02555979,0.03750781,-0.67910842],
 [0.72489008,-0.02574461,0.03771902,-0.68734916],
 [0.71709689,-0.0259306,0.03790763,-0.6954586],
 [0.70925624,-0.02611732,0.03807439,-0.70343714],
 [0.70136723,-0.02630999,0.03823311,-0.71128758],
 [0.69342938,-0.02651357,0.03839474,-0.71901222],
 [0.6854451,-0.02672844,0.0385587,-0.7266112],
 [0.67740789,-0.02695733,0.03872558,-0.73409277],
 [0.66930242,-0.02720534,0.03889682,-0.74147231],
 [0.66113245,-0.02747267,0.03907143,-0.74874733],
 [0.65290314,-0.02775929,0.03924842,-0.75591433],
 [0.64462045,-0.02806502,0.03942689,-0.76296943],
 [0.63629117,-0.02838957,0.03960601,-0.7699084],
 [0.62792278,-0.02873251,0.03978503,-0.77672683],
 [0.61952351,-0.02909324,0.03996324,-0.78342016],
 [0.6111022,-0.02947105,0.04013998,-0.78998376],
 [0.60266576,-0.02986454,0.04031447,-0.79641499],
 [0.59414186,-0.03025661,0.0404807,-0.80277101],
 [0.5855055,-0.03063821,0.04063633,-0.8090694],
 [0.57677344,-0.03100801,0.04078181,-0.81529611],
 [0.56796303,-0.03136461,0.04091757,-0.82143777],
 [0.55909213,-0.0317066,0.04104392,-0.82748177],
 [0.55017907,-0.03203261,0.04116109,-0.83341626],
 [0.54124257,-0.03234134,0.04126923,-0.83923022],
 [0.5323016,-0.03263158,0.04136835,-0.84491351],
 [0.52337535,-0.03290223,0.04145832,-0.85045687],
 [0.51448309,-0.03315236,0.04153887,-0.85585197],
 [0.50564408,-0.03338114,0.0416095,-0.86109141],
 [0.4968775,-0.03358787,0.04166948,-0.86616872],
 [0.48820229,-0.03377189,0.04171776,-0.87107842],
 [0.47963711,-0.0339325,0.04175286,-0.87581592],
 [0.47120019,-0.03406887,0.04177279,-0.88037761],
 [0.46290932,-0.03417983,0.04177481,-0.88476074],
 [0.45477424,-0.03429117,0.04177365,-0.88896539],
 [0.44679818,-0.03444769,0.04179977,-0.89299358],
 [0.43899438,-0.03464417,0.04185223,-0.89684564],
 [0.43137703,-0.03487466,0.04192907,-0.90052183],
 [0.42396119,-0.03513371,0.0420281,-0.90402222],
 [0.41676113,-0.03541644,0.04214706,-0.90734749],
 [0.40979031,-0.03571871,0.04228402,-0.91049884],
 [0.40306116,-0.03603711,0.04243689,-0.91347805],
 [0.396585,-0.03636891,0.04260349,-0.91628739],
 [0.39037329,-0.03671333,0.04278294,-0.91892897],
 [0.38443902,-0.03707127,0.04297527,-0.92140408],
 [0.37879017,-0.03744195,0.04317867,-0.92371625],
 [0.37343303,-0.0378251,0.04339154,-0.92586943],
 [0.36837245,-0.03822088,0.0436125,-0.92786791],
 [0.36361185,-0.03862985,0.04384034,-0.92971618],
 [0.35915318,-0.03905291,0.04407406,-0.93141899],
 [0.35499694,-0.0394913,0.04431281,-0.93298124],
 [0.35114215,-0.03994651,0.04455592,-0.93440796],
 [0.34758643,-0.0404203,0.04480287,-0.93570432],
 [0.34432597,-0.04091462,0.04505321,-0.93687557],
 [0.34135561,-0.04143156,0.04530656,-0.93792702],
 [0.33866887,-0.04197331,0.04556255,-0.93886404],
 [0.33625802,-0.04254212,0.0458208,-0.93969206],
 [0.33411412,-0.04314024,0.04608087,-0.94041652],
 [0.33222714,-0.04376983,0.04634223,-0.94104289],
 [0.33058589,-0.04443267,0.04660403,-0.94157675],
 [0.3291783,-0.04513052,0.04686535,-0.94202363],
 [0.32799153,-0.04586491,0.04712513,-0.94238908],
 [0.32701201,-0.04663718,0.0473822,-0.94267865],
 [0.32622559,-0.04744832,0.04763521,-0.94289788],
 [0.32561764,-0.04829903,0.04788271,-0.94305228],
 [0.32517357,-0.04918965,0.04812316,-0.94314723],
 [0.32487896,-0.05012009,0.04835488,-0.94318792],
 [0.32471928,-0.05108989,0.04857621,-0.9431795],
 [0.32468003,-0.05209819,0.04878541,-0.94312705],
 [0.32474681,-0.0531437,0.0489808,-0.9430356],
 [0.32490538,-0.05422475,0.0491607,-0.94291007],
 [0.3251418,-0.05533927,0.04932348,-0.94275531],
 [0.32544244,-0.0564848,0.04946761,-0.94257607],
 [0.32579407,-0.05765858,0.04959161,-0.94237699],
 [0.3261839,-0.05885753,0.04969411,-0.94216259],
 [0.32659963,-0.06007835,0.04977388,-0.94193728],
 [0.3270295,-0.06131756,0.0498298,-0.94170529],
 [0.3274623,-0.06257159,0.04986091,-0.94147073],
 [0.32788741,-0.06383686,0.04986643,-0.9412375],
 [0.32829484,-0.0651099,0.04984579,-0.94100935],
 [0.32867522,-0.0663874,0.04979859,-0.94078978],
 [0.32901985,-0.06766632,0.04972469,-0.94058209],
 [0.32932077,-0.06894375,0.04962387,-0.94038931],
 [0.32957068,-0.07021732,0.0494963,-0.94021424],
 [0.32976286,-0.0714854,0.04934272,-0.94005935],
 [0.32989129,-0.07274689,0.04916406,-0.93992687],
 [0.32994908,-0.07397851,0.04895753,-0.93982123],
 [0.32992839,-0.07513284,0.04871721,-0.93974941],
 [0.32982516,-0.076208,0.04844578,-0.9397131],
 [0.329636,-0.07720413,0.04814621,-0.93971356],
 [0.32935807,-0.07812186,0.04782154,-0.93975174],
 [0.32898909,-0.07896233,0.04747476,-0.93982832],
 [0.32852725,-0.07972714,0.04710885,-0.93994371],
 [0.32796889,-0.08042649,0.04672897,-0.94009807],
 [0.32730367,-0.08109554,0.04634649,-0.94029135],
 [0.32653042,-0.08173873,0.04596353,-0.94052327],
 [0.3256494,-0.08235695,0.04558114,-0.94079337],
 [0.32466112,-0.08295122,0.04520035,-0.94110105],
 [0.32356634,-0.08352263,0.04482215,-0.94144557],
 [0.32236595,-0.08407235,0.04444749,-0.94182613],
 [0.32106936,-0.08459381,0.04407285,-0.94223985],
 [0.31968625,-0.08508021,0.04369477,-0.94268384],
 [0.31821792,-0.08553248,0.04331429,-0.94315716],
 [0.31666545,-0.08595151,0.04293237,-0.94365891],
 [0.31502965,-0.08633825,0.04254993,-0.94418829],
 [0.3132884,-0.08668807,0.04216709,-0.94475261],
 [0.31134778,-0.08697855,0.04178151,-0.94538436],
 [0.30919488,-0.08720673,0.04139395,-0.9460867],
 [0.30682616,-0.08737202,0.04100548,-0.94685922],
 [0.30423739,-0.08747376,0.04061714,-0.94770154],
 [0.30142734,-0.08751214,0.04022987,-0.94861201],
 [0.29851548,-0.08751887,0.03984205,-0.94954808],
 [0.29556024,-0.08750954,0.03945282,-0.95048919],
 [0.29256039,-0.0874841,0.03906242,-0.95143527],
 [0.2895147,-0.08744255,0.03867106,-0.95238626],
 [0.28642192,-0.08738487,0.03827895,-0.95334206],
 [0.28328078,-0.08731105,0.03788631,-0.95430258],
 [0.28008998,-0.08722106,0.03749331,-0.95526768],
 [0.27684822,-0.08711489,0.03710015,-0.95623723],
 [0.27355416,-0.08699252,0.03670698,-0.95721106],
 [0.27021848,-0.08685413,0.03631269,-0.95818564],
 [0.26688981,-0.08670054,0.03591208,-0.9591471],
 [0.26357355,-0.08653166,0.03550466,-0.9600941],
 [0.26026979,-0.0863473,0.03509049,-0.96102676],
 [0.25697859,-0.08614723,0.03466964,-0.96194525],
 [0.25370004,-0.08593122,0.03424219,-0.96284972],
 [0.25043417,-0.08569901,0.03380822,-0.96374032],
 [0.24718104,-0.08545033,0.03336781,-0.96461721],
 [0.24394068,-0.08518489,0.03292104,-0.96548055],
 [0.24071311,-0.0849024,0.032468,-0.96633049],
 [0.23749833,-0.08460253,0.03200879,-0.9671672],
 [0.23429634,-0.08428495,0.03154351,-0.96799085],
 [0.23110712,-0.0839493,0.03107229,-0.96880159],
 [0.22793065,-0.08359523,0.03059524,-0.9695996],
 [0.22476688,-0.08322236,0.0301125,-0.97038504],
 [0.22161576,-0.08283031,0.02962421,-0.97115807],
 [0.21847721,-0.0824187,0.02913054,-0.97191886],
 [0.21535114,-0.08198714,0.02863167,-0.97266758],
 [0.21223743,-0.08153516,0.0281277,-0.9734044],
 [0.20913565,-0.08106154,0.02761819,-0.97412963],
 [0.20604558,-0.0805656,0.02710318,-0.97484348],
 [0.20296705,-0.08004684,0.02658287,-0.97554612],
 [0.19989987,-0.07950477,0.02605749,-0.9762377],
 [0.19684383,-0.07893892,0.02552727,-0.97691838],
 [0.19379871,-0.07834884,0.0249925,-0.9775883],
 [0.19076428,-0.07773412,0.02445344,-0.97824763],
 [0.18774026,-0.07709437,0.02391042,-0.97889649],
 [0.18472639,-0.07642925,0.02336375,-0.97953503],
 [0.18172237,-0.07573846,0.0228138,-0.98016335],
 [0.17872789,-0.07502176,0.02226093,-0.98078159],
 [0.17574261,-0.07427897,0.02170553,-0.98138985],
 [0.17276618,-0.07350997,0.02114803,-0.98198823],
 [0.16979824,-0.07271472,0.02058886,-0.98257683],
 [0.16683838,-0.07189326,0.02002848,-0.98315572],
 [0.16388622,-0.07104571,0.01946735,-0.98372498],
 [0.16094131,-0.07017228,0.01890598,-0.98428467],
 [0.15800322,-0.0692733,0.01834488,-0.98483484],
 [0.15507148,-0.06834919,0.01778456,-0.98537553],
 [0.15214563,-0.06740048,0.01722558,-0.98590677],
 [0.14922516,-0.06642784,0.0166685,-0.98642859],
 [0.14630958,-0.06543206,0.01611387,-0.98694098],
 [0.14339835,-0.06441406,0.01556229,-0.98744395],
 [0.14049095,-0.06337492,0.01501435,-0.98793749],
 [0.13758682,-0.06231585,0.01447064,-0.98842157],
 [0.13468542,-0.06123825,0.01393177,-0.98889616],
 [0.13178618,-0.06014368,0.01339836,-0.98936122],
 [0.12888852,-0.0590339,0.01287102,-0.98981669],
 [0.12599188,-0.05791088,0.01235038,-0.99026251],
 [0.12309568,-0.05677679,0.01183707,-0.99069861],
 [0.12019934,-0.0556341,0.0113317,-0.99112489],
 [0.11730221,-0.05448457,0.01083486,-0.99154134],
 [0.11440092,-0.05330379,0.01034552,-0.99194965],
 [0.11149346,-0.05208061,0.00986346,-0.99235051],
 [0.10857903,-0.05081612,0.00938915,-0.99274375],
 [0.1056568,-0.04951162,0.00892309,-0.99312921],
 [0.102726,-0.0481686,0.00846575,-0.99350666],
 [0.09978582,-0.04678877,0.0080176,-0.99387591],
 [0.09683548,-0.04537399,0.00757909,-0.99423672],
 [0.0938742,-0.04392631,0.00715066,-0.99458885],
 [0.09090118,-0.04244795,0.00673274,-0.99493207],
 [0.08791566,-0.04094129,0.00632574,-0.99526611],
 [0.08491687,-0.03940883,0.00593004,-0.99559073],
 [0.08190402,-0.03785323,0.00554599,-0.99590567],
 [0.07887635,-0.03627725,0.00517394,-0.99621068],
 [0.07583309,-0.03468376,0.00481417,-0.9965055],
 [0.07277348,-0.03307575,0.00446695,-0.99678988],
 [0.06969673,-0.03145624,0.00413251,-0.99706359],
 [0.06660208,-0.02982837,0.00381103,-0.99732638],
 [0.06348876,-0.02819531,0.00350267,-0.99757803],
 [0.06035599,-0.02656029,0.00320752,-0.99781833],
 [0.05720298,-0.02492654,0.00292566,-0.99804706],
 [0.05402895,-0.02329734,0.00265708,-0.99826402],
 [0.0508331,-0.02167597,0.00240175,-0.99846902],
 [0.04761463,-0.0200657,0.00215961,-0.99866188],
 [0.04437273,-0.01846976,0.00193052,-0.99884243],
 [0.04110657,-0.0168914,0.00171432,-0.99901051],
 [0.03781534,-0.01533378,0.00151078,-0.99916595],
 [0.03449818,-0.01380004,0.00131964,-0.99930861],
 [0.03115423,-0.01229325,0.0011406,-0.99943834],
 [0.02778263,-0.01081639,0.00097331,-0.99955499],
 [0.02438248,-0.00937238,0.00081738,-0.99965843],
 [0.02095289,-0.00796402,0.0006724,-0.99974852],
 [0.01749291,-0.00659403,0.00053791,-0.9998251],
 [0.01400226,-0.00526412,0.00041339,-0.99988802],
 [0.01050149,-0.00394783,0.00029761,-0.99993702],
 [0.00700085,-0.00263169,0.00019012,-0.99997201],
 [0.00350034,-0.00131573,0.00009091,-0.999993],
 [0,0,0,-1]],
[[0,0,0,1],
 [0.00397781,-0.00108664,0.00005945,0.9999915],
 [0.0079553,-0.00217356,0.00011111,0.99996599],
 [0.01193242,-0.00326067,0.00015496,0.99992348],
 [0.01590915,-0.00434793,0.00019098,0.99986397],
 [0.01988545,-0.00543527,0.00021916,0.99978747],
 [0.0238613,-0.00652263,0.00023949,0.99969397],
 [0.02783665,-0.00760994,0.00025196,0.99958349],
 [0.03181148,-0.00869714,0.00025656,0.99945601],
 [0.03578575,-0.00978417,0.00025328,0.99931156],
 [0.03975943,-0.01087096,0.0002421,0.99915011],
 [0.04374308,-0.01194631,0.00022326,0.99897136],
 [0.04775862,-0.01298847,0.00019742,0.99877444],
 [0.05180691,-0.01399918,0.00016487,0.99855898],
 [0.05588795,-0.01498073,0.00012588,0.99832465],
 [0.06000138,-0.01593509,0.00008078,0.99807109],
 [0.06414681,-0.01686419,0.00002986,0.99779797],
 [0.06832373,-0.0177692,-0.00002654,0.99750495],
 [0.07253155,-0.01865089,-0.00008809,0.99719171],
 [0.07676958,-0.01950919,-0.00015437,0.99685796],
 [0.08103682,-0.02034209,-0.00022483,0.99650348],
 [0.08533226,-0.0211472,-0.00029883,0.99612806],
 [0.08965499,-0.02191947,-0.00037559,0.99573158],
 [0.09400417,-0.02265221,-0.00045413,0.99531396],
 [0.09837915,-0.02334087,-0.00053362,0.9948751],
 [0.10277975,-0.02398634,-0.00061376,0.9944147],
 [0.10720587,-0.0245904,-0.00069437,0.99393246],
 [0.11165732,-0.02515563,-0.00077537,0.99342802],
 [0.11613386,-0.02568515,-0.00085677,0.99290104],
 [0.12063517,-0.02618143,-0.00093854,0.99235115],
 [0.12516077,-0.02664488,-0.00102044,0.9917781],
 [0.12971015,-0.02707561,-0.00110222,0.9911816],
 [0.13428284,-0.02747483,-0.00118374,0.99056138],
 [0.13887839,-0.02784464,-0.00126499,0.9899171],
 [0.14349635,-0.02818701,-0.00134598,0.98924844],
 [0.14813638,-0.02850349,-0.00142673,0.98855507],
 [0.15279811,-0.02879544,-0.00150723,0.98783667],
 [0.15748122,-0.0290635,-0.00158745,0.98709293],
 [0.16218542,-0.02930743,-0.00166733,0.98632357],
 [0.16691041,-0.0295271,-0.00174681,0.98552829],
 [0.17165587,-0.02972349,-0.00182605,0.98470678],
 [0.17642123,-0.02989577,-0.00190481,0.98385881],
 [0.18120245,-0.03000964,-0.00197558,0.98298586],
 [0.18599792,-0.03005632,-0.00203555,0.98208821],
 [0.19080743,-0.03004097,-0.00208488,0.98116549],
 [0.19563063,-0.02996846,-0.00212369,0.98021734],
 [0.20046714,-0.02984342,-0.00215213,0.97924341],
 [0.20531652,-0.02967047,-0.00217039,0.97824336],
 [0.21017831,-0.02945437,-0.00217878,0.97721685],
 [0.21505199,-0.02919978,-0.00217763,0.97616355],
 [0.21993696,-0.02891018,-0.00216712,0.9750832],
 [0.22483259,-0.02858858,-0.00214739,0.97397556],
 [0.22973817,-0.02823804,-0.00211865,0.97284043],
 [0.2346528,-0.02786177,-0.00208118,0.97167765],
 [0.23957561,-0.02746278,-0.00203533,0.97048709],
 [0.24450573,-0.02704312,-0.00198129,0.96926864],
 [0.24944235,-0.02660439,-0.00191924,0.96802223],
 [0.25438467,-0.02614868,-0.00184953,0.96674778],
 [0.25933201,-0.02567903,-0.00177291,0.96544516],
 [0.26428367,-0.02519846,-0.00169022,0.96411427],
 [0.26923894,-0.02470959,-0.0016026,0.96275504],
 [0.2741975,-0.02421193,-0.00151047,0.96136738],
 [0.27915883,-0.02370458,-0.00141395,0.95995127],
 [0.28412172,-0.0231872,-0.00131292,0.9585069],
 [0.2890848,-0.02265922,-0.00120726,0.95703453],
 [0.2940463,-0.0221176,-0.00109692,0.95553461],
 [0.29900464,-0.02156032,-0.00098139,0.95400755],
 [0.30395833,-0.02098628,-0.00086016,0.95245376],
 [0.30890597,-0.02039576,-0.00073295,0.95087359],
 [0.31384615,-0.0197891,-0.00059948,0.94926742],
 [0.31877744,-0.01916729,-0.00045953,0.94763566],
 [0.32369834,-0.01853183,-0.00031291,0.94597878],
 [0.32860738,-0.01788471,-0.00015954,0.94429725],
 [0.33350317,-0.01722988,0.00000022,0.94259152],
 [0.33838432,-0.01657157,0.00016587,0.94086206],
 [0.34324977,-0.01591252,0.00033723,0.9391093],
 [0.34809907,-0.0152524,0.00051502,0.93733353],
 [0.35293151,-0.01459218,0.00069951,0.9355351],
 [0.35776054,-0.01393277,0.00089138,0.93370899],
 [0.36264301,-0.01327382,0.00109224,0.93183296],
 [0.36758199,-0.01261526,0.00130315,0.92990464],
 [0.37257395,-0.01195579,0.00152582,0.92792423],
 [0.37761421,-0.01130291,0.00175719,0.92589236],
 [0.38269657,-0.01067879,0.00198473,0.92381024],
 [0.38781892,-0.01008048,0.00220824,0.92167781],
 [0.39297944,-0.00950383,0.0024281,0.91949494],
 [0.39817648,-0.00894477,0.00264432,0.91726141],
 [0.40340832,-0.00839963,0.00285684,0.91497706],
 [0.40867311,-0.00786624,0.00306528,0.91264178],
 [0.41396892,-0.00734306,0.00326915,0.91025553],
 [0.4192911,-0.00681575,0.00347772,0.9078196],
 [0.42463376,-0.00626599,0.00370478,0.90533595],
 [0.4300497,-0.00570723,0.00394705,0.90277855],
 [0.43564744,-0.00516575,0.00419736,0.90009278],
 [0.44138293,-0.00464294,0.00445307,0.89729578],
 [0.44721345,-0.004152,0.00470707,0.89440524],
 [0.4531361,-0.00369481,0.00495885,0.8914199],
 [0.45914815,-0.00327214,0.00520829,0.88833842],
 [0.46524725,-0.00288495,0.00545515,0.88515926],
 [0.47143136,-0.00253432,0.00569903,0.8818807],
 [0.47769868,-0.00222148,0.00593943,0.87850086],
 [0.4840476,-0.00194774,0.00617573,0.8750177],
 [0.4904766,-0.00171458,0.0064072,0.87142912],
 [0.49698419,-0.00152353,0.00663302,0.86773291],
 [0.50356885,-0.00137625,0.0068523,0.86392683],
 [0.51022899,-0.00127441,0.00706411,0.86000864],
 [0.51696285,-0.00121975,0.00726746,0.85597611],
 [0.52376852,-0.00121401,0.00746138,0.85182709],
 [0.53064381,-0.00125891,0.00764486,0.84755951],
 [0.5375863,-0.00135613,0.00781695,0.84317141],
 [0.54459327,-0.00150727,0.00797672,0.838661],
 [0.55166161,-0.00171367,0.00812341,0.8340267],
 [0.55878791,-0.00197655,0.00825631,0.82926714],
 [0.56596849,-0.0022972,0.00837471,0.82438113],
 [0.57320424,-0.0026712,0.00847929,0.8193643],
 [0.58051068,-0.00307687,0.00857502,0.81420167],
 [0.58788443,-0.00351271,0.008662,0.80889093],
 [0.59531937,-0.00397952,0.00873986,0.80343178],
 [0.60280884,-0.00447787,0.00880835,0.79782446],
 [0.61034566,-0.00500806,0.00886739,0.79206973],
 [0.6179222,-0.00557008,0.00891703,0.78616895],
 [0.62553037,-0.00616361,0.00895751,0.78012404],
 [0.63316172,-0.006788,0.00898921,0.77393757],
 [0.64080744,-0.00744223,0.00901267,0.76761267],
 [0.64845854,-0.0081256,0.00902855,0.76115306],
 [0.65610594,-0.00883909,0.00903753,0.75456291],
 [0.66374026,-0.00958088,0.00904049,0.74784714],
 [0.67135203,-0.01034849,0.00903835,0.74101125],
 [0.67893178,-0.01113921,0.00903207,0.73406129],
 [0.68647014,-0.01195016,0.00902263,0.7270038],
 [0.69395787,-0.01277839,0.00901092,0.71984581],
 [0.70138587,-0.0136216,0.0089975,0.71259481],
 [0.70874542,-0.01447672,0.00898316,0.70525857],
 [0.7160282,-0.01534044,0.00896863,0.69784515],
 [0.72322596,-0.01620729,0.0089553,0.6903632],
 [0.73033086,-0.01707381,0.00894384,0.6828216],
 [0.73733569,-0.01793764,0.00893444,0.67522922],
 [0.74423382,-0.01879663,0.00892711,0.66759494],
 [0.75101927,-0.01964885,0.00892171,0.65992756],
 [0.75768668,-0.02049262,0.00891788,0.65223571],
 [0.76423141,-0.02132651,0.0089151,0.64452778],
 [0.77064949,-0.02214936,0.00891263,0.63681185],
 [0.77693774,-0.02296042,0.0089095,0.62909553],
 [0.78309462,-0.02376449,0.00890227,0.62138459],
 [0.78911885,-0.02456346,0.00888856,0.61368482],
 [0.79501057,-0.0253503,0.0088697,0.60600072],
 [0.80076993,-0.02612231,0.00884521,0.59833679],
 [0.8063971,-0.02688044,0.00881285,0.59069746],
 [0.81189295,-0.02762595,0.00877004,0.58308638],
 [0.81725894,-0.0283604,0.00871386,0.57550638],
 [0.8224971,-0.02908564,0.00864089,0.5679594],
 [0.82761003,-0.02980378,0.00854718,0.56044653],
 [0.8326008,-0.03051715,0.0084281,0.55296798],
 [0.83747294,-0.03122825,0.0082782,0.54552301],
 [0.84223041,-0.03193961,0.00809104,0.53810997],
 [0.8468776,-0.03265363,0.00785893,0.53072622],
 [0.8514193,-0.0333723,0.00757268,0.52336805],
 [0.85586079,-0.03409683,0.00722128,0.51603059],
 [0.86020783,-0.0348271,0.00679148,0.50870761],
 [0.86446681,-0.03556086,0.0062674,0.50139134],
 [0.86864344,-0.03626977,0.00565586,0.494076],
 [0.87273817,-0.03685979,0.00505193,0.48676886],
 [0.87675475,-0.03732902,0.00447067,0.47946602],
 [0.88069751,-0.03768336,0.00391902,0.47216152],
 [0.88457082,-0.0379275,0.00340607,0.46484875],
 [0.88837906,-0.03806605,0.00294265,0.45752045],
 [0.89212576,-0.03810464,0.00254109,0.4501702],
 [0.89581348,-0.03805065,0.00221487,0.44279279],
 [0.89944623,-0.03791327,0.00197847,0.43537932],
 [0.90302788,-0.03770494,0.00184594,0.42792006],
 [0.90655992,-0.03748817,0.00174064,0.42040543],
 [0.91004332,-0.03728945,0.00161353,0.41282931],
 [0.91347993,-0.03709997,0.00147289,0.40518618],
 [0.91687131,-0.03691447,0.00132465,0.39747021],
 [0.92021874,-0.03672976,0.00117334,0.38967553],
 [0.92352316,-0.03654396,0.00102254,0.38179637],
 [0.92678518,-0.03635611,0.00087513,0.37382711],
 [0.93000502,-0.03616582,0.00073345,0.36576243],
 [0.93318256,-0.03597315,0.00059936,0.35759738],
 [0.93631727,-0.03577842,0.00047436,0.34932742],
 [0.93941298,-0.03558226,0.00036008,0.3409355],
 [0.94248601,-0.03538608,0.0002592,0.33236707],
 [0.94553527,-0.03519065,0.00017224,0.32361186],
 [0.94855722,-0.03499661,0.00009925,0.31466559],
 [0.95154781,-0.03480452,0.00004008,0.30552481],
 [0.95450255,-0.03461482,-0.00000559,0.29618692],
 [0.95741647,-0.03442783,-0.00003824,0.28665034],
 [0.96027665,-0.03424302,-0.00006287,0.27694074],
 [0.96307093,-0.03405936,-0.00008455,0.26708488],
 [0.9657952,-0.03387627,-0.00010381,0.25708367],
 [0.96844531,-0.03369317,-0.00012115,0.24693812],
 [0.97101709,-0.03350947,-0.000137,0.23664933],
 [0.97350636,-0.03332462,-0.00015171,0.22621849],
 [0.97590893,-0.03313807,-0.0001656,0.21564692],
 [0.97821244,-0.03295513,-0.00018067,0.20497404],
 [0.98039896,-0.03277995,-0.00019439,0.1942764],
 [0.98246784,-0.03261242,-0.00020713,0.18355743],
 [0.98441877,-0.03244962,-0.00021748,0.17281971],
 [0.98625137,-0.03228579,-0.00022158,0.16206733],
 [0.98796559,-0.03212088,-0.00021938,0.15130167],
 [0.98956143,-0.03195501,-0.00021092,0.14052405],
 [0.9910389,-0.0317883,-0.00019626,0.12973577],
 [0.99239801,-0.03162086,-0.00017546,0.11893813],
 [0.99363881,-0.03145281,-0.00014856,0.10813242],
 [0.99476133,-0.03128427,-0.00011564,0.09731994],
 [0.99576565,-0.03111534,-0.00007675,0.08650197],
 [0.99665185,-0.03094615,-0.00003195,0.0756798],
 [0.99742,-0.03077679,0.00001868,0.0648547],
 [0.99807022,-0.03060738,0.00007508,0.05402794],
 [0.99860262,-0.03043803,0.00013719,0.04320079],
 [0.99901734,-0.03026883,0.00020492,0.03237452],
 [0.99931451,-0.03009989,0.00027821,0.02155039],
 [0.9994943,-0.02993132,0.00035699,0.01072963],
 [0.99955688,-0.02976321,0.00044118,-0.00008649],
 [0.99950241,-0.02959566,0.00053071,-0.01089674],
 [0.99933111,-0.02942876,0.00062549,-0.02169988],
 [0.99904318,-0.02926262,0.00072544,-0.03249468],
 [0.99863883,-0.02909732,0.00083049,-0.04327992],
 [0.99811829,-0.02893295,0.00094056,-0.05405436],
 [0.99748182,-0.02876961,0.00105555,-0.06481681],
 [0.99672966,-0.02860737,0.00117539,-0.07556606],
 [0.99586207,-0.02844634,0.0013,-0.08630089],
 [0.99487935,-0.02828659,0.00142927,-0.09702012],
 [0.99378177,-0.0281282,0.00156313,-0.10772254],
 [0.99256964,-0.02797126,0.00170149,-0.11840699],
 [0.99124327,-0.02781583,0.00184425,-0.12907227],
 [0.98980298,-0.02766201,0.00199133,-0.13971722],
 [0.98824911,-0.02750987,0.00214263,-0.15034067],
 [0.98658199,-0.02735948,0.00229806,-0.16094146],
 [0.98480199,-0.02721091,0.00245753,-0.17151843],
 [0.98290947,-0.02706423,0.00262094,-0.18207043],
 [0.9809048,-0.02691951,0.00278819,-0.19259632],
 [0.97878837,-0.02677682,0.0029592,-0.20309497],
 [0.97656058,-0.02663623,0.00313386,-0.21356525],
 [0.97422184,-0.02649779,0.00331207,-0.22400603],
 [0.97177256,-0.02636157,0.00349374,-0.23441619],
 [0.96921317,-0.02622763,0.00367877,-0.24479462],
 [0.96654411,-0.02609602,0.00386705,-0.25514022],
 [0.96376582,-0.02596681,0.00405849,-0.26545189],
 [0.96087875,-0.02584005,0.00425298,-0.27572853],
 [0.95788339,-0.0257158,0.00445042,-0.28596907],
 [0.95478019,-0.02559409,0.00465072,-0.29617241],
 [0.95156965,-0.025475,0.00485376,-0.30633749],
 [0.94825227,-0.02535855,0.00505944,-0.31646324],
 [0.94482854,-0.02524481,0.00526765,-0.3265486],
 [0.94129897,-0.02513381,0.0054783,-0.33659252],
 [0.9376641,-0.0250256,0.00569128,-0.34659395],
 [0.93392445,-0.02492022,0.00590648,-0.35655184],
 [0.93008057,-0.02481771,0.00612379,-0.36646516],
 [0.926133,-0.02471811,0.00634311,-0.3763329],
 [0.9220823,-0.02462146,0.00656433,-0.38615401],
 [0.91792905,-0.02452779,0.00678734,-0.3959275],
 [0.91367381,-0.02443713,0.00701204,-0.40565234],
 [0.90931718,-0.02434952,0.00723832,-0.41532755],
 [0.90485975,-0.02426499,0.00746606,-0.42495212],
 [0.90030212,-0.02418357,0.00769515,-0.43452507],
 [0.8956449,-0.02410527,0.0079255,-0.44404542],
 [0.89088872,-0.02403014,0.00815699,-0.45351218],
 [0.88603421,-0.02395819,0.0083895,-0.4629244],
 [0.881082,-0.02388945,0.00862293,-0.47228112],
 [0.87603273,-0.02382393,0.00885717,-0.48158137],
 [0.87088708,-0.02376165,0.00909211,-0.49082422],
 [0.86564569,-0.02370264,0.00932763,-0.50000872],
 [0.86030924,-0.0236469,0.00956363,-0.50913394],
 [0.85487841,-0.02359446,0.00979999,-0.51819896],
 [0.8493539,-0.02354532,0.0100366,-0.52720284],
 [0.84373639,-0.02349949,0.01027335,-0.5361447],
 [0.83802659,-0.02345698,0.01051013,-0.54502361],
 [0.83222523,-0.02341781,0.01074683,-0.55383868],
 [0.82633301,-0.02338197,0.01098333,-0.56258903],
 [0.82035067,-0.02334947,0.01121953,-0.57127376],
 [0.81427759,-0.02332162,0.01145037,-0.57989396],
 [0.80811129,-0.02330101,0.0116642,-0.58845319],
 [0.80185793,-0.02328696,0.0118606,-0.59694297],
 [0.79554171,-0.02327909,0.01203943,-0.60533174],
 [0.78916702,-0.02327667,0.01220093,-0.61361612],
 [0.78273577,-0.02327901,0.01234544,-0.6217961],
 [0.77624987,-0.02328547,0.0124734,-0.62987168],
 [0.76970812,-0.02329105,0.01259642,-0.63784659],
 [0.7631097,-0.02329218,0.01272429,-0.64572374],
 [0.75645648,-0.02328941,0.01285714,-0.65350278],
 [0.74974368,-0.02328519,0.01299608,-0.66119084],
 [0.74295994,-0.02328386,0.01314296,-0.66880166],
 [0.73610819,-0.02328601,0.01329728,-0.67633252],
 [0.7291924,-0.02329208,0.0134585,-0.68377978],
 [0.72221714,-0.02330244,0.01362612,-0.69113944],
 [0.71518756,-0.02331738,0.01379966,-0.6984072],
 [0.70810937,-0.02333717,0.01397866,-0.70557856],
 [0.7009888,-0.02336196,0.01416271,-0.71264882],
 [0.69383258,-0.02339184,0.01435141,-0.71961323],
 [0.68664575,-0.02342652,0.01454409,-0.72646905],
 [0.67936539,-0.02345502,0.01473092,-0.73327725],
 [0.67196834,-0.0234717,0.01490744,-0.7400577],
 [0.66446699,-0.02347604,0.01507383,-0.74679668],
 [0.65687425,-0.02346737,0.01523004,-0.75348096],
 [0.64920355,-0.0234449,0.01537571,-0.7600978],
 [0.64146879,-0.02340763,0.01551018,-0.76663506],
 [0.63368425,-0.02335433,0.01563229,-0.77308116],
 [0.62586459,-0.02328344,0.01574025,-0.7794252],
 [0.61802475,-0.02319296,0.01583142,-0.78565697],
 [0.61017971,-0.02308211,0.01590365,-0.79176702],
 [0.60233996,-0.02299496,0.01599843,-0.79774799],
 [0.59451855,-0.02294831,0.01613421,-0.80359241],
 [0.58673061,-0.02293783,0.01630915,-0.80929294],
 [0.57899116,-0.02295883,0.01652046,-0.81484305],
 [0.57131508,-0.02300655,0.01676465,-0.82023699],
 [0.56371701,-0.02307634,0.01703785,-0.82546976],
 [0.55621128,-0.02316388,0.01733597,-0.83053712],
 [0.54881184,-0.02326521,0.01765494,-0.83543557],
 [0.54152958,-0.02337693,0.0179909,-0.84016401],
 [0.53437623,-0.02349613,0.01834021,-0.84472103],
 [0.52736469,-0.02362037,0.0186996,-0.84910476],
 [0.52050728,-0.02374772,0.01906615,-0.85331395],
 [0.51381572,-0.02387679,0.01943739,-0.85734794],
 [0.507301,-0.02400663,0.0198112,-0.86120665],
 [0.50097336,-0.02413676,0.02018583,-0.86489054],
 [0.4948433,-0.024268,0.02056086,-0.86839992],
 [0.48892287,-0.02440221,0.02093636,-0.87173426],
 [0.48321975,-0.02453986,0.02131156,-0.87489559],
 [0.47774024,-0.02468186,0.02168624,-0.87788654],
 [0.47248957,-0.02482944,0.02206046,-0.88071019],
 [0.46747179,-0.0249841,0.02243459,-0.88337003],
 [0.46268981,-0.02514765,0.02280927,-0.88586989],
 [0.45814554,-0.02532245,0.02318653,-0.88821384],
 [0.45383956,-0.0255109,0.02356761,-0.89040632],
 [0.4497712,-0.02571548,0.02395344,-0.89245214],
 [0.44593849,-0.02593921,0.02434541,-0.89435637],
 [0.44233788,-0.0261868,0.0247467,-0.89612446],
 [0.43896507,-0.0264614,0.02515833,-0.89776195],
 [0.43581472,-0.02676592,0.0255808,-0.89927456],
 [0.43288046,-0.02710321,0.02601445,-0.90066818],
 [0.4301549,-0.02747604,0.02645934,-0.90194885],
 [0.42762969,-0.02788692,0.0269152,-0.90312277],
 [0.42529559,-0.02833809,0.02738141,-0.90419626],
 [0.42314262,-0.0288316,0.02785709,-0.9051757],
 [0.42116013,-0.02936922,0.02834109,-0.90606753],
 [0.41933689,-0.02995237,0.02883202,-0.90687824],
 [0.41766119,-0.03058213,0.02932824,-0.9076143],
 [0.4161214,-0.03125918,0.02982791,-0.90828197],
 [0.41470603,-0.03198372,0.03032899,-0.90888729],
 [0.4134035,-0.03275556,0.03082933,-0.90943618],
 [0.41220216,-0.03357403,0.03132666,-0.9099345],
 [0.41109042,-0.034438,0.03181865,-0.91038797],
 [0.41005678,-0.0353459,0.03230293,-0.91080219],
 [0.40908996,-0.03629573,0.03277711,-0.91118258],
 [0.40817888,-0.03728504,0.03323882,-0.91153442],
 [0.40731281,-0.03831104,0.03368573,-0.91186283],
 [0.40648132,-0.03937055,0.0341156,-0.91217269],
 [0.40567442,-0.04046017,0.03452626,-0.91246873],
 [0.40488249,-0.04157625,0.0349157,-0.91275543],
 [0.40409641,-0.04271502,0.03528205,-0.91303707],
 [0.40330754,-0.04387269,0.03562365,-0.91331767],
 [0.40250773,-0.04504547,0.03593904,-0.91360102],
 [0.40168936,-0.04622974,0.03622703,-0.91389062],
 [0.40084539,-0.0474221,0.03648667,-0.91418972],
 [0.39996932,-0.04861939,0.03671724,-0.91450125],
 [0.39905531,-0.04981859,0.03691797,-0.91482787],
 [0.39809798,-0.05101748,0.03708893,-0.91517191],
 [0.39709254,-0.05221439,0.03723049,-0.9155354],
 [0.39603304,-0.05338716,0.03733837,-0.91592221],
 [0.39491233,-0.05449134,0.0374041,-0.9163383],
 [0.39372724,-0.05552465,0.03742999,-0.91678507],
 [0.3924752,-0.05648663,0.03741881,-0.91726349],
 [0.39115413,-0.05737733,0.0373734,-0.91777422],
 [0.38976239,-0.05819729,0.03729666,-0.91831765],
 [0.38829877,-0.05894753,0.03719149,-0.91889393],
 [0.38676028,-0.05963782,0.03706358,-0.91950319],
 [0.38513768,-0.06030356,0.03692638,-0.92014612],
 [0.38343018,-0.06094899,0.0367822,-0.92082223],
 [0.38163824,-0.06157473,0.03663206,-0.92153074],
 [0.37976259,-0.06218147,0.03647697,-0.92227072],
 [0.37780415,-0.06277003,0.03631794,-0.92304114],
 [0.37576401,-0.06334127,0.03615594,-0.92384092],
 [0.37365211,-0.06389002,0.03598778,-0.92466591],
 [0.37147868,-0.06441089,0.03581034,-0.92551199],
 [0.36924513,-0.06490446,0.03562462,-0.92637807],
 [0.36695273,-0.06537133,0.03543155,-0.92726312],
 [0.36460252,-0.06581213,0.03523204,-0.92816619],
 [0.36217421,-0.06622265,0.03502552,-0.92909505],
 [0.35958072,-0.06658322,0.03480697,-0.93008433],
 [0.35681027,-0.06689103,0.03457674,-0.93113719],
 [0.35385981,-0.06714535,0.03433579,-0.93225307],
 [0.35072574,-0.06734537,0.03408505,-0.93343145],
 [0.34740691,-0.06749106,0.03382546,-0.93467066],
 [0.34400214,-0.06760937,0.03356022,-0.93593013],
 [0.34055978,-0.06771349,0.0332908,-0.93719029],
 [0.33707875,-0.06780329,0.03301737,-0.93845111],
 [0.33355794,-0.06787863,0.03274013,-0.93971255],
 [0.32999627,-0.06793939,0.03245924,-0.94097455],
 [0.32639261,-0.06798545,0.03217489,-0.94223703],
 [0.3227458,-0.06801667,0.03188722,-0.94349991],
 [0.3190547,-0.06803295,0.03159641,-0.94476308],
 [0.31531813,-0.06803415,0.0313026,-0.94602642],
 [0.31154544,-0.06802037,0.03100502,-0.94728631],
 [0.3077794,-0.06799237,0.03069996,-0.94852854],
 [0.30402475,-0.06794999,0.03038709,-0.94975175],
 [0.30028158,-0.06789298,0.03006645,-0.95095611],
 [0.29654997,-0.06782107,0.02973814,-0.95214183],
 [0.29282998,-0.067734,0.02940223,-0.95330909],
 [0.28912167,-0.06763149,0.0290588,-0.95445808],
 [0.28542507,-0.06751325,0.02870794,-0.955589],
 [0.28174022,-0.067379,0.02834976,-0.95670205],
 [0.27806712,-0.06722844,0.02798436,-0.95779742],
 [0.27440577,-0.06706127,0.02761186,-0.9588753],
 [0.27075617,-0.06687719,0.0272324,-0.9599359],
 [0.26711828,-0.06667589,0.0268461,-0.96097942],
 [0.26349206,-0.06645707,0.02645312,-0.96200604],
 [0.25987746,-0.06622042,0.02605363,-0.96301598],
 [0.25627439,-0.06596565,0.02564779,-0.96400942],
 [0.25268278,-0.06569247,0.02523581,-0.96498656],
 [0.24910252,-0.0654006,0.02481789,-0.9659476],
 [0.24553346,-0.06508969,0.02439417,-0.96689274],
 [0.24197525,-0.06475871,0.02396426,-0.9678223],
 [0.23842765,-0.06440713,0.0235282,-0.9687365],
 [0.23489048,-0.0640346,0.02308624,-0.96963553],
 [0.23136353,-0.0636408,0.02263862,-0.97051958],
 [0.22784659,-0.06322541,0.02218563,-0.97138884],
 [0.22433942,-0.06278817,0.02172755,-0.97224348],
 [0.22084175,-0.06232884,0.02126468,-0.97308368],
 [0.21735333,-0.06184721,0.02079737,-0.97390961],
 [0.21387386,-0.06134313,0.02032596,-0.97472142],
 [0.21040303,-0.06081648,0.01985081,-0.97551928],
 [0.20694052,-0.06026719,0.01937233,-0.97630333],
 [0.20348599,-0.05969527,0.01889091,-0.97707372],
 [0.20003909,-0.05910075,0.01840697,-0.97783058],
 [0.19659943,-0.05848377,0.01792097,-0.97857404],
 [0.19316664,-0.0578445,0.01743336,-0.97930421],
 [0.18974029,-0.0571832,0.01694461,-0.98002122],
 [0.18631997,-0.05650022,0.01645522,-0.98072515],
 [0.18290525,-0.05579598,0.0159657,-0.98141611],
 [0.17949566,-0.05507098,0.01547655,-0.98209418],
 [0.17609075,-0.05432584,0.01498832,-0.98275943],
 [0.17269002,-0.05356126,0.01450155,-0.98341194],
 [0.16929299,-0.05277805,0.01401678,-0.98405177],
 [0.16589916,-0.05197714,0.01353459,-0.98467896],
 [0.16250801,-0.05115956,0.01305554,-0.98529356],
 [0.15911901,-0.05032649,0.01258022,-0.98589559],
 [0.15573163,-0.04947924,0.01210919,-0.98648509],
 [0.15234533,-0.04861926,0.01164307,-0.98706206],
 [0.14895956,-0.04774816,0.01118243,-0.98762651],
 [0.14557378,-0.04686776,0.01072788,-0.98817843],
 [0.14218744,-0.04598005,0.01028004,-0.9887178],
 [0.13879978,-0.04508514,0.00983931,-0.98924473],
 [0.13540783,-0.04416112,0.00940418,-0.98976062],
 [0.13201021,-0.0432022,0.00897455,-0.99026579],
 [0.12860619,-0.04220928,0.00855093,-0.99076017],
 [0.12519505,-0.04118342,0.00813381,-0.99124365],
 [0.12177606,-0.04012583,0.00772367,-0.99171612],
 [0.11834849,-0.03903782,0.007321,-0.99217745],
 [0.11491163,-0.03792087,0.00692626,-0.9926275],
 [0.11146475,-0.03677654,0.0065399,-0.99306612],
 [0.10800712,-0.03560655,0.00616236,-0.99349316],
 [0.10453802,-0.03441269,0.00579406,-0.99390845],
 [0.10105673,-0.03319686,0.0054354,-0.9943118],
 [0.09756251,-0.03196106,0.00508676,-0.99470306],
 [0.09405466,-0.03070736,0.0047485,-0.99508202],
 [0.09053243,-0.0294379,0.00442093,-0.99544851],
 [0.0869951,-0.02815491,0.00410437,-0.99580234],
 [0.08344194,-0.02686065,0.00379906,-0.99614332],
 [0.07987221,-0.02555744,0.00350525,-0.99647125],
 [0.07628518,-0.02424764,0.00322314,-0.99678595],
 [0.0726801,-0.02293362,0.00295288,-0.99708722],
 [0.06905622,-0.02161781,0.00269461,-0.99737488],
 [0.0654128,-0.02030262,0.0024484,-0.99764872],
 [0.06174908,-0.01899049,0.00221431,-0.99790857],
 [0.05806429,-0.01768383,0.00199235,-0.99815422],
 [0.05435765,-0.01638508,0.00178249,-0.9983855],
 [0.0506284,-0.01509663,0.00158466,-0.9986022],
 [0.04687573,-0.01382087,0.00139874,-0.99880413],
 [0.04309886,-0.01256013,0.0012246,-0.99899111],
 [0.03929696,-0.01131672,0.00106205,-0.99916293],
 [0.03546923,-0.01009292,0.00091087,-0.99931939],
 [0.03161482,-0.00889094,0.00077081,-0.99946028],
 [0.02773289,-0.00771293,0.00064157,-0.99958541],
 [0.02382258,-0.00656098,0.00052285,-0.99969454],
 [0.019883,-0.00543711,0.00041429,-0.99978744],
 [0.01591389,-0.00434263,0.00031548,-0.99986389],
 [0.01193508,-0.00325769,0.00022499,-0.99992344],
 [0.00795648,-0.00217223,0.00014224,-0.99996598],
 [0.00397811,-0.00108631,0.00006724,-0.99999149],
 [0,0,0,-1]]]
function freeFlight(t,eva){
 const curve=flightPath[+eva]
 const n=curve.length-1,p=n*(t%8)/8
 const i=Math.floor(p),f=p-i
 const sample=j=>j<0?scale(curve[n+j],-1):j>n?scale(curve[j-n],-1):curve[j]
 const a=sample(i-1),b=sample(i),c=sample(i+1),d=sample(i+2)
 const [x,y,z,w]=unit(b.map((v,j)=>{
   const m=.5*(c[j]-a[j]),r=.5*(d[j]-v),u=c[j]-v
   return v+f*(m+f*(3*u-2*m-r+f*(m+r-2*u)))
 }))
 return frame([1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y)],
              [2*(x*y-w*z),1-2*(x*x+z*z),2*(y*z+w*x)],
              [2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y)])
}
