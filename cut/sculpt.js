// Mira / geometry atelier. World units are centimetres, Y up, Z forward.
const {PI,sin,cos,sqrt,abs,pow,exp,min,max,hypot,atan2}=Math, TAU=2*PI
const add=(a,b)=>a.map((x,i)=>x+b[i]), sub=(a,b)=>a.map((x,i)=>x-b[i]), mul=(a,k)=>a.map(x=>x*k)
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x], unit=a=>mul(a,1/(hypot(...a)||1))
const clamp=x=>max(0,min(1,x)), mix=(a,b,t)=>a+(b-a)*t, smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const G=(x,w)=>exp(-x*x/(w*w)), sgnpow=(x,p)=>Math.sign(x)*pow(abs(x),p)
let seed=801; const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
function spline(k,t){
 let i=0;while(i<k.length-2&&t>k[i+1][0])i++
 let a=k[max(i-1,0)],b=k[i],c=k[i+1],d=k[min(i+2,k.length-1)],h=c[0]-b[0],s=clamp((t-b[0])/h),r=1-s
 return b.slice(1).map((x,j)=>{j++;return x*r*r*(1+2*s)+c[j]*s*s*(1+2*r)+r*s*(r*h*(c[j]-a[j])/(c[0]-a[0])-s*h*(d[j]-x)/(d[0]-b[0]))})
}
// Identical entry point for a single-threaded export and the live
// studio. Each cutter reserves vertex zero for the rigid sentinel.
const job=typeof self==='undefined'?'':self.name
const cutter=job==='Pilot'||job==='EVA'
const capacity=cutter?1050000:2790000
const V=new Float32Array(16*capacity),I=new Uint32Array(6*capacity)
let n=0,m=0,bone=0,secondary=0,weight=0,fitPilot=null
// Four compact tables for the two sleeves of each suit. Header entries
// convert a mesh vertex index to an index in its sleeve's table.
// The four armhole records hold torso start, sleeve start and
// the dimensions of the sleeve's base chart.
const guideData=new Array(4*11).fill(0)
let sleeveGuide
// Neighbours are recorded where skin weights vary. Zero means rigid.
const adjacent=new Uint32Array(4*capacity)
// Vertex layout: position, material, normal, bone, tint, secondary bone, UV, blend, parameter
function grid(nu,nv,fn,col,mat=0,loop=false,winding=1,poles=null,omit=null){
 const start=n,w=nu+1,first=m
 for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
  let u=i/nu,v=j/nv,p=fn(u,v),idx=n++*16,c=typeof col=='function'?col(u,v):col
  if(fitPilot)fitPilot(p,bone)
  if(fitPilot&&(bone===21||bone===43)&&secondary===1){
    const slot=(!polarReady?0:2)+(bone===43?1:0)
    if(!guideData[slot]){
      guideData[slot]=(idx>>4)-guideData.length/4
      const header=4*(7+slot)
      guideData[header+1]=idx>>4
      guideData[header+2]=nu+1
      guideData[header+3]=nv+1
    }
    while((idx>>4)>guideData[slot]+guideData.length/4)guideData.push(0,0,0,0)
    guideData.push(...sleeveGuide)
  }
  V.set([p[0],p[1],p[2],mat,0,0,0,bone,...c,secondary,p[3]??u,p[4]??v,weight,p[5]??0],idx)
  if(j&&i&&!(omit&&omit(i,j))){
    const a=n-1
    if(poles&&poles!=='end'&&j===1){I.set([start,a,a-1],m);m+=3}
    else if(poles&&poles!=='start'&&j===nv){I.set([a-w-1,a-w,start+nv*w],m);m+=3}
    else{I.set([a-w-1,a-w,a,a-w-1,a,a-1],m);m+=6}
  }
 }
 for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
  let k=(start+j*w+i)*16,a=k+(i<nu?16:loop?(1-nu)*16:0),b=k-(i?16:loop?(1-nu)*16:0),c=k+(j<nv?w*16:0),d=k-(j?w*16:0)
  let x=V[a]-V[b],y=V[a+1]-V[b+1],z=V[a+2]-V[b+2],X=V[c]-V[d],Y=V[c+1]-V[d+1],Z=V[c+2]-V[d+2]
  const armSpan=fitPilot&&[3,4,25,26].includes(V[k+7])&&V[k+1]>93&&V[k+1]<129
  const yoke=fitPilot&&V[k+7]<2&&V[k+1]>121&&abs(V[k])>4.42
  const flexingToe=fitPilot&&(V[k+7]===61||V[k+7]===62)&&V[k+2]>5.72
  if(mat===1||mat===11||flexingToe||armSpan||yoke||(V[k+7]>=44&&V[k+7]<=47)||(fitPilot&&(V[k+7]===50||V[k+7]===51||V[k+7]===0)&&V[k+1]>30&&V[k+1]<145.5)||V[k+14]>0&&V[k+14]<1||V[k+14]!==V[a+14]||V[k+14]!==V[b+14]||V[k+14]!==V[c+14]||V[k+14]!==V[d+14]){
    adjacent.set([a>>4,b>>4,c>>4,d>>4],k>>2)
  }
  let nx=y*Z-z*Y,ny=z*X-x*Z,nz=x*Y-y*X,l=sqrt(nx*nx+ny*ny+nz*nz)||1
  V[k+4]=nx/l;V[k+5]=ny/l;V[k+6]=nz/l
 }
 // At a collapsed pole use the limiting tangent plane of the next
 // complete ring. A zero normal would poison interpolated light vectors.
 for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
   const k=(start+j*w+i)*16
   if(V[k+4]||V[k+5]||V[k+6])continue
   const q=k+(j<nv?1:-1)*w*16
   if(V[q+4]||V[q+5]||V[q+6]){
     V[k+4]=V[q+4];V[k+5]=V[q+5];V[k+6]=V[q+6]
   }else V[k+5]=j<nv?-1:1
 }
 // Mirrored patches reverse their face order as well as their normals.
 if(typeof winding==='function')winding=winding((start+Math.floor(nv/2)*w+Math.floor(nu/2))*16)
 if(winding<0){
   for(let j=first;j<m;j+=3){const tmp=I[j];I[j]=I[j+1];I[j+1]=tmp}
   for(let j=start*16;j<n*16;j+=16){
     V[j+4]*=-1;V[j+5]*=-1;V[j+6]*=-1
     // Put the neighbours in winding order once. In a deep fold a
     // transformed bind normal cannot reliably identify the outer side.
     const k=j>>2,temp=adjacent[k]
     adjacent[k]=adjacent[k+1];adjacent[k+1]=temp
   }
 }
 // Close a collapsed row with a triangle fan. A tiny ring near a pole
 // can drop below float precision after the world transform.
 if(poles){
   const single=poles==='start'||poles==='end'
   if(!single&&poles.length!==3)throw Error('A pole normal needs exactly three coordinates')
   for(const top of [false,true]){
     if(single&&top!==(poles==='end'))continue
     const tip=start+(top?nv:0)*w
     const ring=tip+(top?-w:w)
     const at=f=>ring+Math.round(nu*f)%nu
     const flip=top!==(winding>0)
     const u=at(flip?.75:.25),v=at(flip?.25:.75)
     const diff=(a,b)=>[0,1,2].map(j=>V[16*a+j]-V[16*b+j])
     const normal=single?unit(cross(diff(u,v),diff(at(.5),at(0)))):mul(poles,top?1:-1)
     for(let i=0;i<=nu;i++){
       V.set(normal,(tip+i)*16+4)
       if(adjacent[(tip+i)*4]||adjacent[(tip+i)*4+1])
         adjacent.set([u,v,at(.5),at(0)],(tip+i)*4)
     }
   }
 }
}
function ell(p,r,col,mat=0,nu=40,nv=24,shape=1,rot=0){
 const C=cos(rot),S=sin(rot)
 grid(nu,nv,(u,v)=>{
   const a=u*TAU,b=(v-.5)*PI,ring=v===0||v===1?0:cos(b)
   const x=r[0]*sgnpow(sin(a)*ring,shape),y=r[1]*sgnpow(sin(b),shape)
   return [p[0]+x*C-y*S,p[1]+x*S+y*C,p[2]+r[2]*sgnpow(cos(a)*ring,shape)]
 },col,mat,true,1,[-S,C,0])
}
function tube(fn,r,col,mat=0,steps=32,sides=8){
 let A,x,y,p
 grid(sides,steps,(u,v)=>{
 if(u==0){let z=unit(sub(fn(min(1,v+.0003)),fn(max(0,v-.0003))))
 p=fn(v)
 if(!A)A=abs(z[1])<.91?[0,1,0]:[1,0,0]
 y=unit(cross(z,A));x=A=unit(cross(y,z))}
 let a=TAU*u,w=typeof r=='function'?r(v):r
 return [p[0]+w*(x[0]*cos(a)+y[0]*sin(a)),p[1]+w*(x[1]*cos(a)+y[1]*sin(a)),p[2]+w*(x[2]*cos(a)+y[2]*sin(a))]
 },col,mat,true)
}
function line(pts,r,col,mat=0,steps=32,sides=8){
 const k=pts.map((p,i)=>[i,...p])
 tube(t=>spline(k,t*(pts.length-1)),r,col,mat,steps,sides)
}
function ring(p,rx,rz,w,col,mat=0,tilt=0,steps=96){
 tube(t=>[p[0]+rx*sin(t*TAU),p[1]+tilt*cos(t*TAU),p[2]+rz*cos(t*TAU)],w,col,mat,steps,10)
}
function loft(k,col,mat=0,nu=72,nv=64,edit){
 let f,h
 grid(nu,nv,(u,v)=>{
 if(!u){h=mix(k[0][0],k[k.length-1][0],v);f=spline(k,h)}
 let [rx,rz,x=0,z=0]=f,a=u*TAU
 let p=[x+rx*sin(a),h,z+rz*cos(a)]
 return edit?edit(p,a,v):p},col,mat,true)
}
let skin=[.78,.506,.38],black=[.055,.062,.076],rubber=[.115,.132,.15],carbon=[.165,.186,.21],silver=[.58,.61,.62],ice=[.84,.85,.81],white=[.955,.94,.89],flame=[1,.298,.055],gold=[.96,.61,.21],lamp=[1,.46,.13],optic=[.42,.94,1],hair=[.092,.063,.054]
const head=2,chest=1
const stitchData=[[],[]],stations=[[],[]]
let drape,polarReady=false
importScripts('pressure.js')
importScripts('pilot.js')
function progress(message){
 if(job)postMessage({progress:message})
}
function checked(){
 if(n*16>V.length||m>I.length)throw Error('Geometry buffer overflow')
}

if(cutter){
 const eva=job==='EVA'
 n=1
 polarReady=!eva
 makePilot(eva)
 checked()
 const verts=V.subarray(16,n*16),idx=I.subarray(0,m),links=adjacent.subarray(4,n*4)
 const seams=new Uint32Array(stitchData[+eva]),guides=new Float32Array(guideData)
 const rows=stations[+eva]
 postMessage({verts,idx,links,rows,seams,guides,drape},[V.buffer,I.buffer,adjacent.buffer,seams.buffer,guides.buffer,drape.buffer])
}else{
bone=head
// Horizontal cranial sections. Silhouette, anterior plane, temporal line, occiput.
const skull=[[-194,2,.1,-2,-2.1],[-155,225,3.4,-1.5,-6],[-75,356,5.9,-1.15,-9],[60,432,7.55,-.72,-10.2],[225,459,8.37,-.57,-10.95],[395,449,8.50,-.52,-11.2],[475,437,8.45,-.53,-11.1],[575,428,7.91,-.6,-10.8],[697,423,8.18,-.72,-10.2],[780,406,8.31,-.65,-9.4],[874,380,8.37,-.44,-8.5],[968,365,8.48,-.05,-7.2],[1020,349,8.41,.25,-6],[1085,312,8.05,1,-3.5],[1150,246,8.05,2.75,.0],[1210,173,8.16,4.5,2.9],[1240,106,7.88,5.74,4.7],[1258,4,6.74,6.65,6.6]]
const Y=v=>161-(v-580)/62, X=x=>x/62
// Contour fitted to the portrait with a slightly wider opening. X runs from the nose
// towards the temple. Each pair gives the upper and lower edges of
// one eye. The shallow notch next to the tear lake is different on
// each side, as is the height at the outer end. Values run DOWN in Y.
const rimPoints=[
 [92,613.1,613.6,612.9,613.4],
 [93.07,610.02,614.51,609.62,614.21],
 [95.22,606.47,614.03,605.97,613.73],
 [99.52,601.18,612.58,600.48,612.08],
 [105.97,594.99,610.8,593.39,610.4],
 [114.56,585.73,610.49,585.13,609.59],
 [124.23,575.87,609.74,574.87,609.14],
 [134.97,567.37,609.72,565.67,609.32],
 [145.71,561.1,610.73,560.7,610.73],
 [157.53,556.2,612.51,556.3,612.71],
 [172.57,552.15,614.73,552.45,614.73],
 [186.54,550.16,615.87,551.46,616.27],
 [202.65,550.32,614.76,551.52,615.76],
 [217.69,552.21,612.43,553.81,613.63],
 [232.73,556.18,608.58,558.58,609.78],
 [245.62,561.75,604.22,564.45,605.12],
 [257.44,569.65,598.28,571.75,599.48],
 [264.96,575.26,592.38,576.86,593.88],
 [271.41,579.71,588.12,582.21,590.12],
 [276.78,582.01,586.46,584.61,589.36],
 [278.93,583.02,585.34,586.02,588.44],
 [280,583.93,584.33,586.93,587.33]
]
// A shared table keeps the face, globe, lash roots and light-space lid
// mask on one opening. Uniform samples allow cheap linear GPU reads.
const lidData=Float32Array.from(Array.from({length:176},(_,i)=>spline(rimPoints,92+i*(188/175))).flat())
function lids(x,side=1){
 const u=clamp((x-92)/188)*175,i=min(174,Math.floor(u))*4+(side>0?2:0)
 const r=u-Math.floor(i/4)
 return [mix(lidData[i],lidData[i+4],r),mix(lidData[i+1],lidData[i+5],r),max(0,sin(PI*u/175))]
}
function faceZ(x,v,f=spline(skull,v)){
 let [w,z,s]=f,a=abs(x),q=min(1,a/w),e=(dx,dy,sx,sy)=>G(a-dx,sx)*G(v-dy,sy)
 let base=s+(z-s)*pow(max(0,1-q*q),.37)
 let cheeks=.68*e(266,721,127,116)-.24*e(287,886,96,108)+.21*e(120,780,113,121)
 let bridge=1.11*e(0,720,59,174)+.42*e(0,601,72,132)+.48*e(0,763,92,119)
 let eye=-.55*e(191,580,133,86)+.37*e(189,584,90,53)+.36*e(200,476,152,60)-.22*e(91,578,55,70)
 eye+=.084*e(219,457,118,29)+.096*e(264,509,63,53)
 // Keep the orbital rim outside the cornea in three-quarter light.
 eye+=.09*e(218,651,97,52)+.124*e(295,588,63,72)+.118*e(183,514,97,58)
 if(a>76 && a<311 && v>470 && v<695){
   // A shallow spherical bed across the socket counteracts the slope of
   // the cranium. The extra central curvature belongs to the cornea.
   let [lid,tear,d]=lids(a,x),dx=X(a-186),dy=X(v-578)
   let globe=7.49-.125*dx-.301*dx*dx-.314*dy*dy+.094*e(186,578,36.75,36.75)
   // Let the cheek carry the lower lid. The socket follows the globe
   // only at the rim. Further down it eases into the malar plane
   // without the steep return that used to catch a strip of light.
   let lower=smooth(tear+64,tear-1,v)
   let join=lower*(1-.768*(1-lower))
   let socket=smooth(76,134,a)*smooth(311,246,a)*smooth(lid-71,lid+2,v)*join
   eye=mix(eye,globe-base-cheeks-bridge,socket)
   // Roll both lid margins towards the corneal apex and let the
   // far corner of the socket converge onto the lateral tendon.
   eye+=d*(-.024*G(v-lid+25,9.4)+.089*G(v-tear-8,15)-.009*G(v-tear-26,9))
   // Wrap the temporal corner into the zygoma. Pad either side of
   // the outer tendon, with a softer roll towards the cheek.
   eye+=.041*e(255,587,36,53)*smooth(308,267,a)*smooth(472,533,v)*smooth(694,655,v)
   const rim=smooth(76,121,a)*smooth(311,259,a)*smooth(470,517,v)*smooth(695,651,v)
   eye+=rim*(.087*e(229,535,61,35)+.086*e(228,630,86,30)+.066*e(175,637,62,27))
   eye+=d*(.052*G(v-lid+14,20)-.019*G(v-tear-9,11))
   eye-=smooth(76,96,a)*smooth(311,285,a)*(.078*e(100,609,16.5,10.6)+.049*e(275,585,28,17))
 }
 // Rounded alar wings roll underneath the tip. Recess the nares along
 // their slanted openings, leaving the columella forward of the sill.
 let tip=1.04*e(0,809,69,54)+.392*e(0,853,26,31)+.85*e(74,834,34,40)-.157*e(104,840,13,36)
 tip+=G(a-52,21)*(.082*G(v-840+.18*(a-52),10)-.461*G(v-855+.18*(a-52),11))
 tip-=.104*e(53,874,32,17)+.076*e(0,900,43,28)
 let mouth=.35*e(0,979,151,105)-.17*e(145,1019,34,30)-.20*e(0,1101,102,27)+.121*e(22,916,17,45)
 if(v>867 && v<1160 && a<208){
   // Roll both lips into the actual mouth cut. The bow has paired peaks
   // and a central tubercle, the lower lip two softer pads.
   let h=v-seamHeight(a),span=smooth(165,81,a),pad=G(a-43,34)
   mouth+=span*((.349+.071*pad)*G(h+23+5*pad,32.5)+.099*G(a,24)*G(h+11,15)
          +(.422+.067*pad)*G(h-35,35.6)-.268*G(h,9.2))
   mouth+=.049*G(a-39,46)*G(h+53+6*pad,9.2)-.062*e(145,1017,15,14)
 }
 return base+(eye+cheeks+bridge+tip+mouth)*smooth(1,.79,q)
}
// Split at the lip line. Further down, the same rows roll beneath
// the mandible, under the ear and over the occiput to meet the collar.
function seamHeight(x){
 return 1011.5-3.1*G(abs(x)-48,21)+5.2*G(abs(x)-117,35)+1.1*G(abs(x)-136,15)
}
// Sample the same face used for drawing. Each 1.25 mm cell stores
// surface depth in head space, including the bridge and orbital rims.
// Columns run from the centre of the brow out to the temple.
const forehead=new Float32Array(64*145)
for(let j=0;j<145;j++)for(let i=0;i<64;i++){
 const y=153+j/8
 forehead[64*j+i]=faceZ(62*i/8,580-62*(y-161))
}
const aroundHead=624, neckRows=64
// Sweep the lower rim up at the angle of the jaw, below the
// ear. The occipital skin has its own high return into the nape.
const mandible=[[0,1251.4],[.23,1249.2],[.51,1238.6],[.793,1217.3],
 [1.031,1175],[1.217,1126],[1.385,1071],[1.465,1033],[1.54,984],
 [1.721,912],[1.95,882],[2.31,866],[2.66,844],[PI,832]]
const throat=[[140,6.494,5.59,-.96],[143.57,5.532,4.81,-1.27],[145.03,4.928,4.419,-1.534],[146.94,3.919,3.815,-1.762],
 [148.62,3.568,3.741,-1.755],[150.65,3.624,3.894,-1.412],[152.3,4.071,4.21,-1.125],
 [154.28,4.61,4.92,-.718],[159,5.12,5.19,-.98]]
function cranium(a,v){
 const f=spline(skull,v),[w,z,s,b]=f,x=sin(a)*w
 const depth=cos(a)>0?faceZ(x,v,f):s+(s-b)*cos(a)
 // Increase the exposed red margin by turning out the central pads.
 // Carry the original pigment with the skin, tapering each roll to
 // zero on the line of closure and at the corner.
 let y=Y(v)
 if(depth>4 && v>866 && v<1152 && abs(x)<189){
   const h=v-seamHeight(x),t=abs(x)
   const reach=smooth(160,85,t)*smooth(866,908,v)*smooth(1152,1119,v)
   const peak=G(t-39,25),bulb=G(t-39,51)
   const lift=h<0?.062+.018*peak-.006*G(t,17):.041+.011*bulb
   const u=-h/(h<0?52:62)
   y+=reach*lift*u*exp(.5-.5*u*u)+.029*G(t-143,33)*G(h,37)*smooth(189,152,t)
 }
 return [X(x),y,depth]
}
function cervical(a,y){
 const [w,d,z]=spline(throat,y)
 const ang=a-.103*sin(a),side=sin(ang),front=max(0,cos(ang))
 const tendon=G(abs(side)-.32-.084*(y-147),.149)*smooth(145,148,y)*smooth(155,151,y)
 return [(w+.012*tendon+.052*G(y-153.2,1.62))*side,y,
         z+d*cos(ang)+.01*tendon*front+.019*G(y-149.3,1.13)*front**6]
}
const jawRings=Array.from({length:aroundHead+1},(_,i)=>{
 const a=(i/aroundHead-.5)*TAU,f=abs(a)
 const bottom=spline(mandible,f)[0]
 const cut=min(seamHeight(353*sin(a)),bottom-72)
 const start=149.924+.741*smooth(.27,1.59,f)+.512*smooth(1.77,2.68,f)
 const A=cervical(a,start),B=cranium(a,bottom)
 const dom=unit(sub(A,cervical(a,start-.024)))
 const top=unit(sub(cranium(a,bottom-.25),B))
 const d=hypot(...sub(A,B))
 const t0=mul(dom,min(5.1,d*(.429+.41*smooth(.31,1.14,f)+.235*smooth(1.,2.23,f))))
 const t1=mul(top,d*(1.12-.61*smooth(.12,.66,f)+.402*smooth(.93,1.5,f)+.2*smooth(1.74,2.57,f)))
 return {a,bottom,cut,start,A,B,t0,t1}
})
// Roll the chin surface into the submandibular soft tissue. Relax
// the four fields together, so the blend profile shares the same tangent
// as the skin. Circular in u, pinned below the collar and above the chin.
// Local coronal sections in centimetres, sampled from below the
// mastoid along the jaw. Behind the angle of the jaw, a continuous
// taper replaces the projecting bilateral shelf of the facial loft.
const jawWidth=[
 // Z    150   151  152   153   154   155   156   157
 [-5,  1.13,1.19,1.53,2.12,3.19,4.04,4.84,5.31],
 [-4,  2.78,2.86,3.14,3.67,4.28,4.87,5.41,5.74],
 [-3,  3.58,3.72,3.99,4.39,4.87,5.35,5.78,6.01],
 [-2,  3.98,4.11,4.36,4.73,5.16,5.63,5.98,6.08],
 [-1,  4.08,4.19,4.48,4.86,5.24,5.72,5.99,6.12],
 [ 0,  3.94,4.07,4.32,4.65,5.07,5.69,5.98,6.09],
 [ .7, 3.69,3.91,4.23,4.61,5.18,5.74,5.96,6.05],
 [1.5, 3.26,3.59,3.98,4.63,5.41,5.78,5.91,6.01],
 [2.2, 2.71,3.32,3.94,4.91,5.48,5.72,5.92,6.06],
 [3.2, 1.71,2.88,4.18,5.03,5.36,5.58,5.76,5.79],
 [4.2, 1.04,2.61,4.12,4.80,5.12,5.27,5.42,5.47],
 [5.3, .78,2.57,3.92,4.39,4.73,4.97,5.05,5.14]]
function ramus(x,y,z){
 const a=abs(x)
 if(y>157.04||y<149.68||z>5.07||z<-5.1)return 0
 const w=smooth(149.78,151.94,y)*smooth(157.03,154.78,y)*smooth(-5.1,-2.86,z)*smooth(5.21,3.35,z)*smooth(2.38,3.79,a)
 if(w<.0001)return 0
 const line=spline(jawWidth,z).map((q,i)=>[150+i,q])
 return (spline(line,y)[0]-a)*Math.sign(x)*w*.447
}
// Intersect the chin and jaw with a fan of vertical planes. The
// mesh loops lean along the jaw on both sides, so find the contour
// in each plane before rounding the lower border in centimetres.
function roundJaw(start){
 const stride=aroundHead+1,at=(i,j)=>16*(start+j*stride+aroundHead/2+i)
 const steps=112,rows=166,pivot=1.26,delta=1.56/steps
 const arc=new Float64Array(rows),y=new Float64Array(rows),r=new Float64Array(rows)
 const curve=new Float64Array((steps+1)*rows*2)
 const wt=Array.from({length:22},(_,d)=>G(d+1,9))
 const gain=1/(1+2*wt.reduce((a,b)=>a+b))
 for(let n=0;n<=steps;n++){
   const a=delta*n,sa=sin(a),ca=cos(a)
   for(let j=0;j<rows;j++){
     let k=at(0,j),d=-sa*(V[k+2]-pivot)
     while(k<at(175,j)){
       const e=V[k+16]*ca-(V[k+18]-pivot)*sa
       if(e>=0){
         const t=d/(d-e)
         y[j]=mix(V[k+1],V[k+17],t)
         r[j]=mix(V[k],V[k+16],t)*sa+(mix(V[k+2],V[k+18],t)-pivot)*ca
         break
       }
       d=e;k+=16
     }
     if(j)arc[j]=arc[j-1]+hypot(r[j]-r[j-1],y[j]-y[j-1])
   }
   const step=.099-.028*smooth(.18,.89,a)
   for(let j=35;j<=126;j++){
     let h=y[j],w=r[j]
     for(const sign of [-1,1]){
       let u=j
       for(let m=0;m<wt.length;m++){
         const s=arc[j]+sign*(m+1)*step
         while(u>0&&u<rows-1&&sign*(arc[u]-s)<0)u+=sign
         const v=u-sign,f=clamp((s-arc[v])/(arc[u]-arc[v]))
         h+=wt[m]*mix(y[v],y[u],f)
         w+=wt[m]*mix(r[v],r[u],f)
       }
     }
     const q=(n*rows+j)*2
     curve[q]=gain*h-y[j];curve[q+1]=gain*w-r[j]
   }
 }
 for(let i=-155;i<=155;i++)for(let j=36;j<126;j++){
   const k=at(i,j),x=V[k],z=V[k+2],a=atan2(abs(x),z-pivot)
   if(a>1.49)continue
   const u=a/delta,n=Math.floor(u),t=u-n,s=1-t
   const weight=[s*s*s,4-6*t*t+3*t*t*t,4-6*s*s+3*s*s*s,t*t*t]
   let dy=0,dr=0
   for(let l=0;l<4;l++){
     const q=(abs(n+l-1)*rows+j)*2
     dy+=curve[q]*weight[l]/6;dr+=curve[q+1]*weight[l]/6
   }
   const mid=smooth(1.46,.74,a)*smooth(35,52,j)*smooth(126,76,j)
   const face=G(x,2.76)*smooth(5.95,7.91,z)
   V[k]+=mid*dr*sin(a)*Math.sign(x)
   V[k+1]+=mid*(dy-.119*G(x,2.63)*G(z-4.619,1.844))
   V[k+2]+=mid*(dr*cos(a)+.104*face)
 }
}

function fairNeck(start){
 const stride=aroundHead+1,first=10,last=127,count=last-first+1
 const A=new Float64Array(stride*count*4),B=new Float64Array(A.length)
 const offset=(j,i)=>16*(start+(j+first)*stride+i)
 for(let j=0;j<count;j++)for(let i=0;i<stride;i++){
   const k=offset(j,i),q=4*(j*stride+i)
   A[q]=V[k];A[q+1]=V[k+1];A[q+2]=V[k+2];A[q+3]=V[k+14]
 }
 // A normalized convolution across the unequal rows damps the triangular
 // imprint of the last facial section without flattening the jaw corner.
 for(let axis=0;axis<2;axis++){
   const R=axis?16:24
   const kernel=Array.from({length:2*R+1},(_,d)=>G(d-R,axis?6.92:10.54))
   const scale=1/kernel.reduce((sum,v)=>sum+v,0)
   for(let j=0;j<count;j++)for(let i=0;i<aroundHead;i++){
     let x=0,y=0,z=0,w=0
     for(let d=-R;d<=R;d++){
       const k=4*(axis?(min(count-1,max(0,j+d))*stride+i):(j*stride+(i+d+aroundHead)%aroundHead))
       const v=kernel[d+R]
       x+=v*A[k];y+=v*A[k+1];z+=v*A[k+2];w+=v*A[k+3]
     }
     const q=4*(j*stride+i)
     B[q]=x*scale;B[q+1]=y*scale;B[q+2]=z*scale;B[q+3]=w*scale
   }
   A.set(B)
 }
 for(let j=1;j<count-1;j++)for(let i=0;i<stride;i++){
   const k=offset(j,i),q=4*(j*stride+i%aroundHead)
   const t=smooth(24,35,j+first)*smooth(125,74,j+first)
   // The side of the cheek is almost parallel to the section rows.
   // Ease out across a wider band here to avoid a second edge.
   const side=abs(i-aroundHead*.5)
   const angle=smooth(79,133,side)*smooth(171,142,side)
   const cheek=smooth(24,35,j+first)*smooth(125,36,j+first)
   for(let c=0;c<3;c++)V[k+c]=mix(V[k+c],A[q+c],mix(t,cheek,angle))
   V[k+14]=mix(V[k+14],A[q+3],t);V[k+11]=1
   const b=k>>4
   adjacent.set([b+(i<aroundHead?1:1-aroundHead),b-(i?1:1-aroundHead),b+stride,b-stride],4*b)
 }
 roundJaw(start)
 // Keep a continuous taper from the collar into the underside of each
 // ear. Widen the neck wall and nape without moving the front profile.
 for(let j=1;j<count-1;j++)for(let i=0;i<stride;i++){
   const k=offset(j,i),x=V[k],y=V[k+1],z=V[k+2]
   const support=smooth(144.73,147.96,y)*smooth(125,96,j+first)*smooth(154.38,149.2,y)
   const side=smooth(3.48,-1.61,z)
   const root=.143+.014*G(y-147.25,1.58)
   // The rigid seal sits higher behind the ear. Blend to its narrower
   // allowance at the back to keep the skin inside the lining.
   const rear=smooth(20,26,j+first)*smooth(125,96,j+first)*smooth(154.63,149.55,y)
   V[k]+=x*mix(root*side*support,.133*rear,smooth(-1.99,-4.11,z))
   V[k+2]-=.379*rear*smooth(-.58,-5.69,z)
 }
 for(let j=1;j<count-1;j++)for(let i=0;i<stride;i++){
   const k=offset(j,i),q=k>>2
   const delta=(x,y)=>[0,1,2].map(c=>V[16*adjacent[q+x]+c]-V[16*adjacent[q+y]+c])
   V.set(unit(cross(delta(0,1),delta(2,3))),k+4)
 }
}
// The orbital chart continues across each ear. Leave an opening in the
// temporal grid and reuse its boundary vertices when we reach the skull.
// Column numbers below are measured on the right side of the head.
const temporalCut=[442,490,10,181]
const orbitalCut=[331,386,115,162]
function refinedCell(i,j){
 if(!i||!j)return false
 const [left,right,low,high]=temporalCut
 const x=i>aroundHead/2?i:aroundHead-i+1
 const [l,r,b,t]=orbitalCut
 return x>left&&x<=right&&j>low&&j<=high||x>l&&x<=r&&j>b&&j<=t
}
const upperSeam=n,underJaw=n+397*(aroundHead+1)
for(let upper of [true,false]){
 const rows=upper?396:101+neckRows
 grid(aroundHead,rows,(u,t)=>{
   const {a,bottom,cut,start,A,B,t0,t1}=jawRings[Math.round(u*aroundHead)]
   const row=Math.round(rows*t)
   if(!upper&&row<neckRows){
     secondary=1
     let p,r=0
     if(row<36){
       p=cervical(a,mix(140,start,row/36))
       weight=1.-smooth(146.38,start+2.14,p[1])
     }else{
       // Cubic Hermite bridge with the limiting tangent of each surface.
       r=(row-36)/(neckRows-36)
       const q=1-r
       p=A.map((x,k)=>x*q*q*(1+2*r)+B[k]*r*r*(1+2*q)+r*q*(t0[k]*q-t1[k]*r))
       const front=smooth(1.83,.54,abs(a))
       const under=sin(PI*r)**2
       const jaw=smooth(.32,1.21,abs(a))*smooth(2.38,1.59,abs(a))
       p[1]+=(.048*front+.289*jaw)*under
       p[0]+=sin(a)*jaw*under*(.22*r-.159)
       p[2]+=(.071*(1.-front)+.054*front)*under
       const pad=smooth(.084,.66,r)*smooth(1.57,.42,abs(a))
       const y=149.936+.071*p[0]*p[0]+1.203*G(p[2]-2.469,3.625)+.314*max(0,p[2]-6.66)**2
       p[1]=mix(p[1],y,pad*.852)+.041*front*under
       p[0]+=.33*sin(4.27*a)*G(a,.51)*under*r
       weight=1.-smooth(146.38,start+2.14,start+r*max(2.68,hypot(...t0)))
     }
     // The portrait ends on the face. Pigment and pores continue around
     // the underside without projecting the lower lip onto the throat.
     const join=smooth(.31,1,r)
     p[0]+=ramus(...p)
   // A shallow seat hidden by the concha lets the ear canal recede
   // behind the plane of the cheek without the scalp filling the bowl.
   if(abs(p[0])>6.27&&abs(p[1]-159.6)<2.34&&abs(p[2]-.185)<1.56){
     const seat=G(p[2]-.185,.747)*G(p[1]-159.6,1.054)
     const rim=smooth(1.56,1.13,abs(p[2]-.185))*smooth(2.34,1.65,abs(p[1]-159.6))
     p[0]-=Math.sign(p[0])*.308*seat*rim*smooth(6.27,6.54,abs(p[0]))
   }
     // The floor of the mouth rises behind the chin. Broaden the
     // bearing surface below the mental eminence into the jawline.
     const hyoid=G(p[2]-3.924,2.448)*G(p[0],2.82)
     const facePad=G(p[2]-6.59,1.084)*G(p[0],1.872)
     p[1]+=smooth(148.12,150.34,p[1])*smooth(1,.715,r)*(.094*hyoid-.157*facePad)
     return [...p,(639+62*p[0])/1254,mix(1445,bottom,join)/1254,cos(a)*join]
   }
   weight=0;secondary=0
   const v=upper?mix(cut,-194,t):mix(bottom,cut,(row-neckRows)/101)
   const p=cranium(a,v)
   let texX=639+62*p[0]-7*smooth(460,180,v)
   p[0]+=ramus(...p)
   return [...p,texX/1254,v/1254,cos(a)]
 },skin,upper?1:11,true,1,null,upper?refinedCell:null)
 if(!upper)fairNeck(n-(rows+1)*(aroundHead+1))
}
// The jaw chart is much denser on its upper side. Fair the skin
// behind the angle of the jaw in centimetres along each meridian
// across both charts, without moving the point of the chin or collar.
function softenMastoid(){
 const stride=aroundHead+1,last=224
 const id=(j,i)=>j>165?upperSeam+stride*(j-165)+i:underJaw+j*stride+i
 const arc=new Float64Array(last+1)
 const pts=new Float64Array(3*(last+1))
 const weights=Array.from({length:13},(_,i)=>G(i,5.38))
 const gain=1/(weights.reduce((s,x)=>s+x,0)*2-1)
 for(let i=0;i<stride;i++){
   if(abs(i-aroundHead*.5)<90||abs(i-aroundHead*.5)>246)continue
   for(let j=0;j<=last;j++){
     const k=id(j,i)*16,h=3*j
     pts[h]=V[k];pts[h+1]=V[k+1];pts[h+2]=V[k+2]
     if(j>0)arc[j]=arc[j-1]+hypot(pts[h]-pts[h-3],pts[h+1]-pts[h-2],pts[h+2]-pts[h-1])
   }
   for(let j=22;j<last;j++){
     const k=id(j,i)*16,x=V[k],y=V[k+1],z=V[k+2]
     const w=smooth(149.1,152.6,y)*smooth(157.51,155.7,y)*smooth(-6.67,-3.85,z)*smooth(4.87,.93,z)*smooth(3.06,4.36,abs(x))
     if(w<.00001)continue
     let a=x,b=y,c=z
     for(const sign of [-1,1]){
       let u=j
       for(let h=1;h<=12;h++){
         const s=arc[j]+sign*h*.249
         while(u>0&&u<last&&sign*(arc[u]-s)<0)u+=sign
         const v=u-sign
         const f=(s-arc[v])/(arc[u]-arc[v])
         const r=weights[h]
         a+=r*mix(pts[3*v],pts[3*u],f)
         b+=r*mix(pts[3*v+1],pts[3*u+1],f)
         c+=r*mix(pts[3*v+2],pts[3*u+2],f)
       }
     }
     V[k]=mix(x,a*gain,w);V[k+1]=mix(y,b*gain,w);V[k+2]=mix(z,c*gain,w)
     if(j===165)V.set(V.subarray(k,k+3),16*(upperSeam+i))
   }
 }
 for(let j=21;j<last;j++)for(let i=0;i<stride;i++){
   const k=id(j,i),p=k*16
   if(V[p+1]<148.7||V[p+1]>158||V[p+2]>5.19||abs(V[p])<2.97)continue
   const di=16*id(j,(i+1)%aroundHead),dj=16*id(j,(i+aroundHead-1)%aroundHead)
   const up=16*id(j+1,i),lo=16*id(j-1,i)
   const delta=(a,b)=>[V[a]-V[b],V[a+1]-V[b+1],V[a+2]-V[b+2]]
   const normal=unit(cross(delta(di,dj),delta(up,lo)))
   V.set(normal,p+4)
   if(j===165)V.set(normal,16*(upperSeam+i)+4)
 }
}
softenMastoid()
// Both the sculpt and the wet surface use this trace on Mira's portrait.
// Each triplet is horizontal distance from centre, top edge, bottom edge.
// The paired peaks, valley and corners are deliberately asymmetric.
const lipOutline=[
 [-156,1014,1014],[-146,1010.5,1019.5],[-134,1001,1029],[-118,989,1042],
 [-98,976,1059],[-78,965,1072],[-60,958,1080],[-49,954,1084],[-30,948,1088],
 [-23,947.8,1088.6],[-9,952.1,1089],[0,955,1089],[11,951.9,1088],
 [25,945.5,1087.8],[33,944.3,1087.5],[46,948.8,1086.3],[63,957,1082.3],
 [84,966,1074.3],[103,975,1064],[118,986,1051],[133,998,1035.5],
 [144,1008,1023.5],[156,1014,1014]
]
const borderData=Float32Array.from(Array.from({length:161},(_,i)=>{
 const u=2*i-160
 return [...spline(lipOutline,u),seamHeight(u),0]
}).flat())
// The inner coordinate measures travel from the closed mouth to the
// border on each side. Past that edge use mm to blend into the face.
// Entries are sagittal displacements in mm through the central lobe,
// the bow, the wing, and the turn into the corner of the mouth.
const lipStations=[0,31,60,85,110,130,150]
const lipSections=[
 [-2.36,0,0,0,0,0,0,0],
 [-2.13,-0.217,-0.065,-0.106,-0.03,-0.036,0.025,0],
 [-1.91,-1.107,-1.152,-0.804,-0.46,-0.213,0.01,0],
 [-1.68,-2.148,-2.14,-1.477,-0.986,-0.612,-0.141,0],
 [-1.47,-2.878,-2.786,-1.994,-1.37,-0.735,-0.252,0],
 [-1.32,-3.004,-3.485,-2.567,-1.884,-1.16,-0.402,0],
 [-1.17,-3.17,-3.992,-2.861,-2.271,-1.439,-0.57,0],
 [-1.085,-3.167,-3.71,-2.774,-2.138,-1.425,-0.693,0],
 [-1,-2.74,-3.11,-2.28,-1.59,-1.22,-0.56,0],
 [-0.915,-2.657,-2.979,-2.134,-1.427,-1.021,-0.433,0],
 [-0.8,-2.678,-3.01,-2.192,-1.538,-0.943,-0.372,0],
 [-0.62,-2.629,-2.654,-2.069,-1.472,-1.013,-0.434,0],
 [-0.46,-2.6,-2.569,-2.227,-1.556,-1.152,-0.47,0],
 [-0.29,-2.764,-2.669,-2.417,-1.927,-1.306,-0.414,0],
 [-0.19,-2.94,-2.676,-2.398,-1.889,-1.258,-0.428,0],
 [-0.11,-2.62,-2.357,-2.142,-1.639,-1.112,-0.461,0],
 [0,-2.85,-2.41,-2.11,-1.65,-1.23,-0.55,0],
 [0.066,-2.439,-2.192,-1.861,-1.602,-1.134,-0.533,0],
 [0.14,-2.001,-1.921,-1.575,-1.522,-1.119,-0.521,0],
 [0.24,-1.344,-1.472,-1.146,-1.172,-1.078,-0.481,0],
 [0.4,-0.548,-0.656,-0.625,-0.82,-0.773,-0.267,0],
 [0.51,-0.004,0.024,-0.249,-0.507,-0.585,-0.174,0],
 [0.62,0.603,0.591,0.195,-0.346,-0.416,-0.105,0],
 [0.72,0.912,0.913,0.391,-0.296,-0.359,-0.065,0],
 [0.8,0.671,0.546,0.104,-0.271,-0.251,-0.054,0],
 [0.86,0.215,0.061,-0.228,-0.289,-0.224,-0.071,0],
 [0.938,0.025,-0.025,-0.265,-0.36,-0.181,-0.104,0],
 [1,0.141,0.375,0.013,-0.303,-0.121,-0.11,0],
 [1.09,0.865,1.026,0.719,0.2,0.065,-0.051,0],
 [1.22,1.654,1.793,1.249,0.611,0.197,0.023,0],
 [1.39,1.616,1.607,1.166,0.556,0.19,0.113,0],
 [1.62,0.663,0.679,0.454,0.2,0.075,0.075,0],
 [1.89,0,0,0,0,0,0,0]
]
// Carry the lower pad around the dental arch. The painted ends
// taper at different rates in the left and right cheeks.
const lowerArch=[
 [-150,0],[-127,-.32],[-104,-.85],[-91,-.91],[-76,-.719],
 [-54,-.172],[-32,.26],[0,.363],[32,.198],[54,.129],
 [80,-.057],[103,-.426],[117,-.451],[136,-.16],[150,0]
]
function lipRoll(u,v){
 const a=abs(u)
 if(a>=150||v<856||v>1152)return [0,0]
 const f=u*.5+80,i=Math.floor(f)
 const read=n=>mix(borderData[i*4+n],borderData[i*4+4+n],f-i)
 const top=read(0),bottom=read(1),seam=read(2)
 const h=v-seam,extent=max(13,h<0?seam-top:bottom-seam)
 const r=abs(h)/extent
 const beyond=max(0,abs(h)-extent)
 const t=Math.sign(h)*(r<=1?r:1+beyond/62+6.2*(1/extent-1/62)*(1-exp(-beyond/6.2)))
 const cut=spline(lipSections,t)
 const z=spline(lipStations.map((e,i)=>[e,cut[i]]),a)[0]
 const edge=smooth(150,133,a)
 // Preserve the photographed outline and the seal at the dental arch.
 // Let the upper margin descend towards the corners and narrow the
 // lateral vermilion before it meets the cheek.
 const stretch=(h<0?-1.118+.29*G(a-37,24)-.591*G(a-85,28):.326-.66*G(a-78,41))*smooth(147,75,a)
 const y=-Math.sign(h)*stretch*r*exp(.5-.5*r*r)*smooth(2.15,1.47,abs(t))
 // Roll around the traced edge. Allow the tissue underneath to
 // displace towards the chin, reducing the sharpness of the sulcus.
 const margin=(extent-abs(h))/6.2
 const arc=h<0
   ? (.139*G(margin-.66,.85)-.104*G(margin+.03,1.42))*smooth(144,100,a)
   : (.41*G(margin-2.42,1.47)+.78*G(margin-.93,1.15)-.68*G(margin+3.24,2.95))*smooth(107,50,a)
 const turn=h>0?.274*G(margin+.27,2.91)*smooth(98,46,a):0
 const hollow=h>0?-.234*G(margin+3.15,2.24)*G(a,67)-.372*G(margin-2.53,1.73)*G(a,65):-.408*G(margin+1.04,3.24)*G(a,49)
 const support=h>0?spline(lowerArch,u)[0]*G(margin-.15,6.57)*smooth(0,min(36,extent*.92),h)*smooth(1.94,1.34,t):0
 // The centre of the upper lip turns over the seam below the paired
 // peaks. The pads below it tip toward the opening. Release the turn
 // into the chin as the lower lip crosses the sides of the arch.
 const upper=-.206*G(t+.3,.345)*G(a,42)-1.018*G(t+.691,.477)*G(a-22,86)
          +.286*G(t+1.382,.516)*G(a-17,76)-.459*G(t+.412,.373)*G(a-52,34)
 const lower=.264*G(t-.241,.236)*G(a-42,49)-1.264*G(t-.673,.553)*G(a,116)
          -.312*G(t-.356,.431)*G(a,26)-.753*G(t-1.168,.443)*G(a-26,82)
 const wing=-.486*G(a-84,34)*G(t-.147,.693)+.164*G(a-52,24)*G(t-.44,.396)-.516*G(a,94)*G(t,.622)
 const ease=(h<0?upper:lower)*smooth(0,.19,r)+wing
 return [.1*edge*(y+turn),.1*edge*(z+arc+support+hollow+ease)]
}
// Apply the roll after fitting the jaw so the pose change is local.
// Keep only the affected rows for the comparison switch. The two
// versions share all of the other geometry, hair and textures.
const profileRows=[]
function rememberRow(from,count){
 const at=16*from,row=V.slice(at,at+16*count)
 profileRows.push([at,row])
 return row
}
const halfMouth=57,lipMargins=[]
function shapeVermilion(){
 const stride=aroundHead+1,center=aroundHead/2
 const move=[]
 for(const upper of [true,false]){
   const first=upper?upperSeam:underJaw+165*stride
   const step=upper?stride:-stride
   const rows=upper?54:76
   for(let j=0;j<rows;j++){
     const row=rememberRow(first+step*j+center-halfMouth,2*halfMouth+1)
     if(j===0)lipMargins.push(row)
   }
   for(let j=0;j<rows;j++)for(let i=center-halfMouth;i<=center+halfMouth;i++){
     const k=16*(first+step*j+i)
     const u=V[k+12]*1254-639,v=V[k+13]*1254
     if(V[k+2]<4)continue
     const [dy,dz]=lipRoll(u,v)
     // Ease the wings out horizontally, tapering the change
     // before the cheek loop and the transition to the chin.
     const plane=smooth(166,138,abs(V[k])*62)*smooth(55,46,abs(i-center))*smooth(875,939,v)*G(v-seamHeight(u),83)
     V[k]+=0.086*Math.sign(u)*smooth(0,130,abs(u))*plane*smooth(rows-2,rows-18,j)
     // Carry both sides of the seam, including their lining, through
     // the same oblique return at the corner of the mouth.
     const corner=.06*G(abs(u)-117,44)*smooth(167,139,abs(u))*G(v-seamHeight(u),49)
     const cupid=(.018*G(abs(u)-45,27)-.011*G(u,22))*G(v-seamHeight(u),26)
     V[k+1]+=(j>0?dy:0)+(corner+cupid)*smooth(rows-2,rows-13,j)*smooth(55,51,abs(i-center))
     V[k+2]+=dz
     move.push(k)
   }
   // The corners fan out into the cheek. Fair along the surface so
   // the lip does not turn into a hard diagonal crease as it tapers.
   // Reuse the scratch space for the three-component lower return.
   const fair=new Float32Array((2*halfMouth+1)*rows*3)
   for(let pass=0;pass<7;pass++){
     let count=0
     for(let j=1;j<rows-1;j++)for(let i=center-halfMouth+1;i<center+halfMouth;i++){
       const k=16*(first+step*j+i),p=k+2,strideY=16*step
       const side=smooth(34,114,abs(V[k])*62)
       const reach=smooth(56,51,abs(i-center))*smooth(155,132,abs(V[k])*62)*smooth(rows-1,rows-12,j)*smooth(.1,2.6,j)
       const hor=(V[p+16]+V[p-16])*.5,vertical=(V[p+strideY]+V[p-strideY])*.5
       const along=mix(.18,.61,side)
       fair[count++]=mix(V[p],mix(hor,vertical,upper?.49:.58),reach*along)
     }
     count=0
     for(let j=1;j<rows-1;j++)for(let i=center-halfMouth+1;i<center+halfMouth;i++){
       V[16*(first+step*j+i)+2]=fair[count++]
     }
   }
   if(upper){
     // One convex roll from the upper pad to the traced edge. Use
     // height in model space, since rows get closer near the corners.
     // Continue the very same slope into the skin above the bow.
     for(let i=center-halfMouth+1;i<center+halfMouth;i++){
       const at=j=>16*(first+step*j+i)
       const y=j=>V[at(j)+1],z=j=>V[at(j)+2]
       const edge=j=>{
         const k=at(j)
         return V[k+13]*1254-spline(lipOutline,V[k+12]*1254-639)[0]
       }
       const a=abs(V[at(0)+12]*1254-639)
       const amount=smooth(137,84,a)
       if(!amount)continue
       let j=1
       while(j<rows-9&&edge(j)>0)j++
       if(j<4||edge(j)>0)continue
       const u=edge(j-1)/(edge(j-1)-edge(j))
       const rimY=mix(y(j-1),y(j),u),rimZ=mix(z(j-1),z(j),u)-.021*G(a-42,41)
       const centre=mix(y(0),rimY,.386+.121*smooth(43,101,a))
       let k=1
       while(k<j&&y(k)<centre)k++
       const tip=mix(z(k-1),z(k),(centre-y(k-1))/(y(k)-y(k-1)))
       let n=j+1
       while(n<rows-2&&y(n)<rimY+.356)n++
       const h=rimY-centre,height=y(n)-rimY
       const turn=.115, slope=(2+turn)*(rimZ-tip)/h
       const out=(z(n+1)-z(n-1))/(y(n+1)-y(n-1))
       for(let r=1;r<n;r++){
         const p=y(r)-centre
         if(p<-.114)continue
         const t=p/h,w=(y(r)-rimY)/height
         const up=(w*w*(3-2*w))
         const face=mix(rimZ,z(n),up)+height*w*(1-w)*((1-w)*slope-w*out)
         const pad=tip+(rimZ-tip)*t*t*(1-turn+turn*t)
         V[at(r)+2]=mix(z(r),w>=0?face:pad,amount*smooth(-.114,.047,p))
       }
     }
     // At the fork of the bow, share curvature between adjacent
     // meridians while preserving the unmodified lip border coordinates.
     const width=2*halfMouth-1
     for(let pass=0;pass<9;pass++){
       let index=0
       for(let j=1;j<rows-1;j++)for(let i=center-halfMouth+1;i<center+halfMouth;i++){
         const k=16*(first+step*j+i),d=16*step
         const u=V[k+12]*1254-639, v=V[k+13]*1254
         const mask=smooth(138,98,abs(u))*smooth(2,7,j)*smooth(891,918,v)
         const horiz=(V[k+18]+V[k-14])*.5
         const amount=(V[k+1]-V[k+1-d])/(V[k+1+d]-V[k+1-d])
         const vert=mix(V[k+2-d],V[k+2+d],amount)
         fair[index++]=mix(V[k+2],mix(horiz,vert,.36),.432*mask)
       }
       for(let j=1;j<rows-1;j++)for(let k=0;k<width;k++){
         V[16*(first+step*j+center-halfMouth+1+k)+2]=fair[width*(j-1)+k]
       }
     }
   }
   // Soften the turn of the lower lip into the cheek, taking the
   // mean along its width. Work across the lip, never over the cut.
   if(!upper){
     for(let pass=0;pass<19;pass++){
       let cursor=0
       for(let j=1;j<rows-1;j++)for(let i=center-halfMouth+1;i<center+halfMouth;i++){
         const k=16*(first+step*j+i),p=k+2
         const weight=smooth(55,43,abs(i-center))*smooth(2,12,j)*smooth(58,38,j)
         const rate=.51*weight*smooth(5,26,abs(i-center))*smooth(165,144,abs(V[k])*62)
         fair[cursor++]=mix(V[p],(V[p-16]+V[p+16])*.5,rate)
       }
       cursor=0
       for(let j=1;j<rows-1;j++)for(let i=center-halfMouth+1;i<center+halfMouth;i++)
         V[16*(first+step*j+i)+2]=fair[cursor++]
     }
     // Slide the red edge up around the pad. Interpolate positions
     // on the finished surface so the skin and tissue meet on the
     // curved underside. The opening, jaw and pigment stay pinned.
     const rowWidth=halfMouth*2+1
     let count=0
     for(let j=1;j<rows;j++)for(let i=center-halfMouth;i<=center+halfMouth;i++){
       const k=16*(first+step*j+i),u=V[k+12]*1254-639
       const h=V[k+13]*1254-spline(lipOutline,u)[1]
       const slide=(4.12+.11*G(abs(u)-55,20))*G(h,30.3)*smooth(120,43,abs(u))*smooth(4,17,j)
       const floorSlide=Math.floor(slide),q=k-16*step*floorSlide
       const t=slide-floorSlide
       for(let c=0;c<3;c++)fair[3*count+c]=mix(V[q+c],V[q+c-16*step],t)
       count++
     }
     for(let j=1;j<rows;j++)for(let i=0;i<rowWidth;i++){
       const k=16*(first+step*j+center-halfMouth+i)
       for(let c=0;c<3;c++)V[k+c]=fair[3*((j-1)*rowWidth+i)+c]
     }
   }
 }
 // Re-evaluate the one-sided derivatives on either side of the opening
 // before joining the two tangent planes beyond each mouth corner.
 const delta=(a,b)=>[V[a]-V[b],V[a+1]-V[b+1],V[a+2]-V[b+2]]
 for(const k of move){
   const q=k>>2
   const e=delta(16*adjacent[q],16*adjacent[q+1])
   const f=delta(16*adjacent[q+2],16*adjacent[q+3])
   V.set(unit(cross(e,f)),k+4)
 }
}
shapeVermilion()
// Share the tangent plane outside the lips. Both boundary rows are sampled
// in the same order, so this also removes a fine line on the cheek in raking light.
function blendMargins(U,a,L,b,weld){
 const na=[U[a+4],U[a+5],U[a+6]],nb=[L[b+4],L[b+5],L[b+6]]
 const mean=unit(add(na,nb))
 for(const [target,k,p] of [[U,a,na],[L,b,nb]])target.set(unit(p.map((v,i)=>mix(v,mean[i],weld))),k+4)
}
for(let i=0;i<=aroundHead;i++){
 let a=16*(upperSeam+i),b=16*(n-aroundHead-1+i)
 const column=i-aroundHead/2+halfMouth
 const local=column>=0&&column<=2*halfMouth
 const weldX=local?lipMargins[0][16*column]:V[a]
 let weld=V[a+2]<0?1:smooth(1.99,2.38,abs(weldX))
 // On the continuous skin the lighting also needs neighbours from
 // across the chart edge after the lip corners move with the cheeks.
 if(weld===1){
   adjacent[(a>>2)+3]=(b>>4)-aroundHead-1
   adjacent[(b>>2)+2]=(a>>4)+aroundHead+1
 }
 blendMargins(V,a,V,b,weld)
 if(local)blendMargins(lipMargins[0],16*column,lipMargins[1],16*column,weld)
}
// Each section begins at the floor of the concha. Follow the
// surface over the helix, around its
// free edge, down into the groove behind the cartilage and back to
// the exact ring of skull vertices. All distances are in centimetres.
function temporalSurface(s){
 const [a,b,c,d]=temporalCut
 const id=(i,j)=>upperSeam+(s>0?i:aroundHead-i)+j*(aroundHead+1)
 const h=(i,j)=>id(i,j)*16
 const perimeter=[]
 for(let j=c;j<d;j++)perimeter.push(id(a,j))
 for(let i=a;i<b;i++)perimeter.push(id(i,d))
 for(let j=d;j>c;j--)perimeter.push(id(b,j))
 for(let i=b;i>a;i--)perimeter.push(id(i,c))
 // Invert the y,z coordinates of a quadrilateral of the skull.
 // This retains the existing cheek silhouette and the UV chart of the
 // neighbouring skin even at the slanted return under the earlobe.
 const at=(y,z)=>{
   let u=465-8.41*z,v=87+22*(y-159.34)+3.32*z
   let i,j,k,e,f,g,dx,dy
   for(let it=0;it<6;it++){
     i=max(a-5,min(b+4,Math.floor(u)));j=max(0,min(d+5,Math.floor(v)))
     k=h(i,j);e=k+16*s;f=k+16*(aroundHead+1);g=f+16*s
     dx=u-i;dy=v-j
     let u1=V[e+1]-V[k+1],v1=V[f+1]-V[k+1],w1=V[g+1]-V[f+1]-u1
     let u2=V[e+2]-V[k+2],v2=V[f+2]-V[k+2],w2=V[g+2]-V[f+2]-u2
     const y0=y-V[k+1]-u1*dx-(v1+w1*dx)*dy
     const z0=z-V[k+2]-u2*dx-(v2+w2*dx)*dy
     if(abs(y0)+abs(z0)<.000002)break
     u1+=w1*dy;v1+=w1*dx;u2+=w2*dy;v2+=w2*dx
     const det=u1*v2-v1*u2
     u+=(y0*v2-z0*v1)/det
     v+=(z0*u1-y0*u2)/det
   }
   const at=l=>mix(mix(V[k+l],V[e+l],dx),mix(V[f+l],V[g+l],dx),dy)
   return [s*at(0),at(12),at(13),at(15)]
 }
 return {at,perimeter}
}
// Lines of cartilage run across the dish and bifurcate above it.
// Integrate a narrow Gaussian over the centre line. At a branch or
// narrowing the relief fades along the fold as well as across it.
function earLine(keys){
 const path=keys.map((p,i)=>[i,...p])
 const count=keys.length*7
 const points=[]
 let a=spline(path,0)
 for(let i=1;i<=count;i++){
    const b=spline(path,i*(keys.length-1)/count)
    const d=hypot(b[0]-a[0],b[1]-a[1])
    const w=(a[2]+b[2])*.5
    points.push([(a[0]+b[0])*.5,(a[1]+b[1])*.5,1/(w*w),d/(sqrt(PI)*w)])
    a=b
 }
 return (z,h)=>{
   let field=0
   for(let i=0;i<points.length;i++){
     const p=points[i],x=z-p[0],y=h-p[1],d=(x*x+y*y)*p[2]
     if(d<14)field+=p[3]*exp(-d)
   }
   return field
 }
}
// The antihelix separates into two legs above the bowl. The lower
// one has a steeper underside, with a shallow triangular fossa between.
const earStem=earLine([[.668,-1.007,.159],[.302,-1.124,.226],[-.112,-1.052,.276],
 [-.536,-.769,.276],[-.703,-.339,.316],[-.804,.091,.324],[-.748,.482,.325],
 [-.641,.882,.347],[-.528,1.342,.362],[-.477,1.793,.266]])
const earFork=earLine([[-.738,.572,.298],[-.466,.834,.271],[-.209,.967,.241],[.051,1.079,.178],[.264,1.283,.151]])
const earCrus=earLine([[-.55,.049,.166],[-.282,.244,.152],[.027,.458,.152],[.293,.693,.161],[.401,1.003,.184],[.424,1.529,.227]])
const tragalBank=earLine([[.779,.261,.24],[.677,-.006,.234],[.599,-.225,.186],[.558,-.401,.168],[.72,-.502,.213]])
const rimBeds=[]
function auricularPatch(s){
 const start=n,first=m
 const plate=temporalSurface(s)
 const y0=159.34,a=1.73,b=2.64,slope=.159,shift=.08
 const polar=(z,h)=>atan2(h/b,(z+slope*h-shift)/a)
 // The first two values mark the outside crest. Then follow height
 // above the temple, freedom of the outer fold and its rolled width.
 const course=[
  [1.255,-.541,.008,0,.17],[1.112,.092,.009,0,.163],[.944,.617,.055,0,.176],
  [.717,1.179,.463,.192,.215],[.511,1.64,.74,.475,.209],[.251,2.034,1.025,.851,.217],
  [-.228,2.287,1.119,.962,.217],[-.756,2.227,1.184,1,.222],[-1.192,1.976,1.199,1,.231],
  [-1.456,1.487,1.242,1,.235],[-1.566,.783,1.177,1,.216],[-1.575,.12,1.151,1,.193],
  [-1.441,-.512,1.137,1,.163],[-1.227,-.993,1.092,1,.162],[-.882,-1.405,1.051,1,.184],
  [-.521,-1.826,1.004,1,.198],[-.115,-2.158,.965,.986,.261],[.241,-2.379,.993,.979,.294],
  [.543,-2.459,1.019,.922,.293],[.868,-2.43,.976,.727,.275],[1.133,-2.262,.868,.411,.287],
  [1.219,-1.956,.627,.165,.234],[1.24,-1.612,.328,.041,.198],[1.202,-1.287,.109,0,.181],
  [1.216,-.876,.012,0,.166]]
 let last=-PI,column=[]
 for(const [z,h,e,v,w] of course){
   let t=polar(z,h)
   if(t<last)t+=TAU
   last=t;column.push([t,hypot((z+slope*h-shift)/a,h/b),e,v,w])
 }
 const twin=(p,k)=>[p[0]+k,...p.slice(1)]
 const track=[...column.map(p=>twin(p,-TAU)),...column,...column.map(p=>twin(p,TAU))]
 const headAngles=plate.perimeter.map((idx,i)=>{
    let k=idx*16,z=V[k+2],h=V[k+1]-y0
    let angle=polar(z,h)
    if(i===0)last=angle
    if(angle<last)angle+=TAU
    last=angle
    return [angle,hypot((z+slope*h-shift)/a,h/b)]
 })
 const phase=headAngles[0][0]
 // Radial ordinates live along a tilted ellipse. A lower back rim
 // draws into the lobule while the upper return rises into the helix.
 const ray=t=>{
    const [r0,e,v,w]=spline(track,t)
    const dh=b*sin(t),dz=a*cos(t)-dh*slope,metric=hypot(dh,dz)
    // The superior rim is a soft roll with a shallow bump at its
    // posterior bend. Its height and angle differ on either side.
    const notch=G(t-2.693-.07*s,.093),tip=G(t-2.661-.067*s,.044)
    const scallop=.0045*sin(8.73*t+.341*s)+.0021*sin(15.33*t-.731*s)
    const r=r0+(.011*notch+.0024*tip+scallop)*smooth(1.327,1.572,t)*(1.-smooth(3.653,4.533,t))
    const h=dh*r,z=shift+dz*r
    const skull=plate.at(y0+h,z)[0]
    const x=skull+e
    return {t,dh,dz,r,e,f:clamp(v),width:w,metric,x}
 }
 // Pigment, occlusion and the back of the rim travel in the three
 // otherwise constant vertex colour channels of the cranial skin.
 function pointAt(L,r,height,pink,cavity,back,absolute=false){
    const h=L.dh*r,z=shift+L.dz*r,y=y0+h
    const [base,u,v,cosine]=plate.at(y,z)
    const id=n++
    V.set([s*(absolute?height:base+height),y,z,1,0,0,0,head,
       skin[0]+.184*pink,skin[1]-.468*cavity,skin[2]+.417*back,0,
       u,v,0,cosine],id*16)
    return id
 }
 function bowl(L,q){
   const r=L.r*q,h=L.dh*r,z=shift+L.dz*r,d=L.r*(1-q)*L.metric
   const fz=z+.043*s*G(h-1.176,.75)-.024*s*G(h+.485,.46)
   const fh=h-.033*s*G(h-.549,.672)
   const fork=earFork(fz,fh),stem=earStem(fz,h),crus=earCrus(z,fh),bank=tragalBank(fz,h)
   const arch=.387*stem+.251*fork-.252*fork*stem
   const canal=G(z-.297+.186*(h+.125),.157)*G(h+.187,.283)
   const mouth=G(z-.243+.124*(h+.072),.294)*G(h+.257,.473)
   const cymba=G(fh-.734-.329*fz-.361*fz*fz,.133)*G(fz+.076,.347)
   const cavum=G(fh-.246-.543*z-.167*z*z,.121)*G(z-.012,.283)
   const lake=G(h+.276,.63)*G(z-.007,.597)
   const fossa=G(fz+.093-.137*(fh-1.34),.338)*G(fh-1.437,.321)
   const scapha=G(d-.398,.097)*G(fh-.99,1.169)*G(z+1.22,.807)
   const concha=G(fz+.113-.135*h,.398)*G(h+.153,.584)
   const bridge=G(z-.675,.346)*G(h+.257,.429)
   const notch=G(z-.584+.482*(h+.671),.201)*G(h+.68,.167)
   const hollow=G(z-.382-.287*(h+.511),.334)*G(h+.472,.237)
   const anti=G(z-.187-.26*(h+.764),.188)*G(h+.762,.214)
   const below=G(h+1.346-.042*z,.149)*G(z-.179,.41)
   const pad=G(z-.527,.838)*G(h+2.023,.66)
   const crest=smooth(1.726,1.19,h)*crus*smooth(-.596,-.197,z)
   const wing=.197*mouth+.179*canal+.101*hollow+.113*concha
   const valley=G(d-.379,.141)*smooth(.156,.794,L.f)*smooth(-1.841,-.368,h)
   const shoulder=.216*bridge+.276*bank-.139*notch
   const ear=7.207-.168*z+.043*h-.047*G(h+1.246,.5)+.487*pad
   // The lower leg of the antihelix continues down into the
   // antitragus. The shallow fold under it disappears into the lobe.
   const pocket=G(z-.385+.291*h,.172)*G(h-.464,.187)
   const land=G(h+1.199-.163*z,.094)*G(z+.024,.259)
   const line=G(z-.797+.138*(h+.472),.122)*G(h+.26,.429)
   const vein=.014*G(h-.817+.61*(z+.294),.054)*G(z+.146,.291)
   const relief=arch+.281*crest-.138*fossa-.099*cymba-.117*valley-.126*lake-wing+shoulder+.111*anti-.068*below-.021*cavum-.058*scapha-.051*pocket+.014*land-.027*line+vein
   const lobule=smooth(-1.303,-2.08,h)
   // Small changes of curvature along the upper rim and around
   // the piercing. The contact hollow blends into the soft lobule.
   const hole=hypot(z-.55,h+1.962)
   const seat=.038*G(hole,.162)-.012*G(hole-.249,.104)
   const rimlet=.031*G(d-.287,.112)*G(z+.984,.32)*G(h-1.46,.36)
   const fold=.029*G(h+1.49+.237*z,.147)*G(z+.358,.412)
   const shape=ear+relief-seat-rimlet+fold
   const rise=G(d,L.width*(1.16+.487*lobule))*(1-smooth(.546,.943,d))
   const fade=smooth(0.,.419,d)
   const pin=smooth(.474,1.011,z)*(1.-smooth(.149,.521,L.f))
   const edgeWeight=mix(rise,1.-smooth(0.,.797,d),pin)
   // At the front, carry the tangent of the temple under the
   // tragus. The rim turns into the face and vanishes here.
   const root=smooth(.632,1.11,z)*smooth(-1.782,-1.173,h)*(1.-smooth(.196,.657,L.f))
   const level=plate.at(y0+h,z)[0]+L.e
   const x=mix(shape,mix(L.x,level,root),edgeWeight)
   const tragalReturn=smooth(.11,.38,z)*G(z-.584,.204)*G(h+.309,.356)*fade
   // The free tip of the tragus curls over the opening. Tuck the
   // antihelix behind it and roll the crus inward at the upper edge.
   const bend=.16*tragalReturn+.048*crest*fade+.029*anti*fade
   const rose=clamp(.45+.513*L.f*rise+(.129*stem+.188*pad+.231*crest+.164*bridge)*fade-.121*root*edgeWeight)
   const occlusion=(.187*valley+.148*cymba+.094*fossa+.107*notch+.051*lake+.275*mouth+.558*canal+.126*hollow+.061*below+.138*scapha+.116*cavum+.087*concha+.081*pocket)*fade
   const idx=pointAt(L,r,x,rose,occlusion,0,true)
   V[idx*16+2]-=bend
   V[idx*16+1]-=.045*crest*fade
   return idx
 }
 function rimSection(L){
   const w=L.width,f=L.f,e=L.e
   const run=L.metric*(1.028-L.r)
   const floor=min(.559,run*.704)
   // The helix turns under, the root of the tragus blends straight
   // into the cheek. Limit the turn where the two ends of the ridge
   // rejoin soft tissue. Ordinates below are offsets from the skull.
   const reach=mix(.241,.521,smooth(.58,.889,e))
   const knots=[
    [0,e,1,0,0],
    [mix(run*.092,w*.776,f),e*mix(.914,.873,f),.78,.036,.02],
    [mix(run*.178,w,f),e*mix(.684,.62,f),.708,.078,.202],
    [mix(run*.304,w*.721,f),e*mix(.466,.425,f),.556,.141,.62],
    [mix(run*.412,-w*.104,f),e*mix(.257,.319,f),.445,.236,.904],
    [mix(run*.514,-reach*.697,f),e*mix(.095,.279,f),.369,.324,.986],
    [mix(run*.612,-reach,f),e*mix(.024,.132,f),.279,.412,1.],
    [mix(run*.693,-reach*.903,f),-.051*f,.198,.394,.994],
    [mix(run*.804,-reach*.302,f),-.077*f,.097,.283,.739],
    [mix(run*.903,floor*.523,f),-.024*f,.029,.098,.29],
    [run,0,0,0,0]]
   const key=knots.map(([delta,x,p,c,b],i)=>[i,delta,x,p*mix(.45-.121*smooth(.632,1.11,shift+L.r*L.dz)*smooth(-1.782,-1.173,L.r*L.dh)*(1.-smooth(.196,.657,L.f)),.963,f),c*f,b*f])
   const prev=key[1]
   key.unshift([-1,-prev[1],prev[2],key[0][3],0,0])
   key.push([11,run*2-key[10][1],key[10][2],0,0,0])
   return key
 }
 // Stitch concentric loops by polar angle. Increase the count away
 // from the pole, and use the irregular meridian spacing of the head
 // again outside the helix. Each interior edge belongs to two faces.
 const triangle=(i,j,k)=>{
   I[m++]=i;I[m++]=s>0?j:k;I[m++]=s>0?k:j
 }
 let prev
 const join=ring=>{
    if(prev){
      const n0=prev.ids.length,n1=ring.ids.length,A=prev.ids,B=ring.ids
      if(n0===1){
        for(let j=0;j<n1;j++)triangle(A[0],B[(j+1)%n1],B[j])
      }else{
        const angle=(row,i)=>i===row.ids.length?row.theta[0]+TAU:row.theta[i]
        let i=0,j=0
        while(i<n0||j<n1){
          const k=A[i%n0],h=B[j%n1]
          if(i<n0&&(j===n1||angle(prev,i)+angle(prev,i+1)<angle(ring,j)+angle(ring,j+1))){
            triangle(k,A[++i%n0],h)
          }else triangle(k,B[++j%n1],h)
        }
      }
    }
    prev=ring
 }
 const regular=n=>Array.from({length:n},(_,j)=>ray(phase+TAU*j/n))
 const contour=regular(264)
 for(let j=0;j<=96;j++){
   const loop=j===0?[contour[0]]:j<4?regular(22):j<9?regular(44):j<21?regular(88):j<46?regular(132):contour
   join({theta:loop.map(L=>L.t),ids:loop.map(L=>bowl(L,j/96))})
 }
 const sections=contour.map(rimSection)
 rimBeds.push({side:s,base:n,segments:contour.length})
 for(let j=1;j<=46;j++){
   const ids=contour.map((L,i)=>{
      const [d,x,p,c,f]=spline(sections[i],j*10/46)
      return pointAt(L,L.r+d/L.metric,x,clamp(p),max(0,c),clamp(f))
   })
   join({theta:contour.map(L=>L.t),ids})
 }
 // Carry skin to the untouched original vertices at the shoulder of
 // the patch. Here time steps in polar coordinates would leave a crease,
 // so take samples along the 3D surface instead.
 const outer=headAngles.map(([t,r])=>({t,r,dh:b*sin(t),dz:a*cos(t)-slope*b*sin(t)}))
 for(let j=0;j<18;j++){
    const ids=outer.map(L=>pointAt(L,mix(1.074,L.r,j/18),0,0,0,0))
    join({theta:outer.map(L=>L.t),ids})
 }
 join({theta:outer.map(L=>L.t),ids:plate.perimeter})
 // In this rigid, high-valence patch use angle-weighted normals. At
 // its perimeter the original face takes over, including animation.
 const normals=new Float64Array((n-start)*3)
 function addFace(i,j,k){
   if(i<start)return
   const a=i*16,b=j*16,c=k*16
   const u=V[b]-V[a],v=V[b+1]-V[a+1],w=V[b+2]-V[a+2]
   const x=V[c]-V[a],y=V[c+1]-V[a+1],z=V[c+2]-V[a+2]
   const X=v*z-w*y,Y=w*x-u*z,Z=u*y-v*x
   const l=sqrt(X*X+Y*Y+Z*Z)
   const weight=atan2(l,u*x+v*y+w*z)/max(1e-14,l)
   const o=(i-start)*3
   normals[o]+=X*weight;normals[o+1]+=Y*weight;normals[o+2]+=Z*weight
 }
 for(let i=first;i<m;i+=3){
   const x=I[i],y=I[i+1],z=I[i+2]
   addFace(x,y,z);addFace(y,z,x);addFace(z,x,y)
 }
 for(let i=start;i<n;i++){
   let k=(i-start)*3
   const x=normals[k],y=normals[k+1],z=normals[k+2]
   const size=sqrt(x*x+y*y+z*z)
   if(!(size>.000001))throw Error('Folded cartilage at '+i)
   V.set([x/size,y/size,z/size],i*16+4)
 }
}
for(const s of [-1,1])auricularPatch(s)
// Both lids share the facial surface. Subdivide just the moving
// part of each socket, so a grazing view resolves a rounded margin
// even while the upper lid travels down across the cornea.
const lidCharts=[]
function orbitalPatch(s){
 const [left,right,bottom,top]=orbitalCut
 const start=n,res=4
 const u0=s>0?left:aroundHead-right,v0=bottom
 const w=(right-left)*res-1,h=(top-bottom)*res-1
 const index=(i,j)=>start+j*w+i
 const outer=(i,j)=>upperSeam+u0+i+(v0+j)*(aroundHead+1)
 const coords=(u,v)=>[(u-u0)*res-1,(v-v0)*res-1,start]
 lidCharts[s>0?1:0]={coords,w}
 grid(w-1,h-1,(a,b)=>{
    const u=u0+(1+(w-1)*a)/res,r=v0+(1+(h-1)*b)/res
    const j=Math.floor(u),angle=TAU*(u/aroundHead-.5)
    const cut=mix(jawRings[j].cut,jawRings[j+1].cut,u-j)
    const v=mix(cut,-194,r/396)
    const p=cranium(angle,v)
    return [...p,(639+62*p[0])/1254,v/1254,cos(angle)]
 },skin,1)
 // Join the dense interior to the untouched ring. A fan splits
 // every original edge exactly once and reuses its two endpoints.
 function join(span,at,inside){
   const end=span*res-2
   let i=0,j=0
   while(i<span||j<end){
     const a=at(i),b=inside(j)
     if(i<span&&(j===end||res*(i+.5)<j+1.5)){
       I[m++]=a;I[m++]=at(++i);I[m++]=b
     }else{
       I[m++]=a;I[m++]=inside(++j);I[m++]=b
     }
   }
 }
 const U=right-left,V=top-bottom
 join(U,i=>outer(i,0),i=>index(i,0))
 join(V,i=>outer(U,i),i=>index(w-1,i))
 join(U,i=>outer(U-i,V),i=>index(w-1-i,h-1))
 join(V,i=>outer(0,V-i),i=>index(0,h-1-i))
}
for(const side of [-1,1])orbitalPatch(side)
// Close the last thin oval under the part. Pair opposite sides
// across its short axis to keep the pole free of a long, dense fan.
{
 const top=upperSeam+396*(aroundHead+1)
 const row=i=>top+i
 const emit=(a,b,c)=>{I[m++]=row(a);I[m++]=row(b);I[m++]=row(c)}
 emit(0,1,aroundHead-1)
 for(let i=1;i<aroundHead/2;i++){
   const far=aroundHead-i
   emit(i,i+1,far)
   if(i+1<aroundHead/2)emit(i+1,far-1,far)
 }
}
// The lip folds back over the front of the dental arch, then goes
// around the crowns, up to the palate or down to the floor of the
// mouth. Both paths end on the same rear wall behind the tongue.
// Store a reference to the moving margin and a distance in grid rows.
const lipSegments=44,lipCenter=upperSeam+aroundHead/2
const innerRim=n,spanOral=2*lipSegments+1
// Keep the aperture one fraction of a mesh interval inside the last
// welded pair, even when widening or adjusting the two corners.
const apertureR=min(-V[16*(lipCenter-lipSegments)],V[16*(lipCenter+lipSegments)])
borderData[7]=apertureR-.02037
// Offsets into the posed face buffer for the two moving rims.
// Dental lighting samples these same vertices after skinning.
borderData[15]=lipCenter-lipSegments
borderData[19]=underJaw+165*(aroundHead+1)+aroundHead/2-lipSegments
borderData[23]=lipSegments*2
function mouthLining(original){
grid(lipSegments*2,40,(u,v)=>{
 const ref=lipCenter+Math.round((u*2-1)*lipSegments)
 const data=original?lipMargins[0]:V
 const base=16*(original?halfMouth+ref-lipCenter:ref)
 const x=data[base],y=data[base+1],z=data[base+2]
 const side=Math.sign(v-.5),step=Math.round(min(v,1-v)*40)
 const upper=side>0
 const r=abs(x)/(original?2.43137:apertureR)
 const w=clamp(step/6),s=clamp((step-6)/6),a=clamp((step-12)/8)*PI*.5
 // Keep the vestibule open, even at the two last premolars.
 const width=x+.704*Math.sign(x)*r**3.57
 const A=width*width
 const wall=8.318-.177*A
 const shared=smooth(2.735,3.128,abs(width))
 const hi=mix(wall,8.16-.175*A,s*s)
 const low=mix(wall,7.704-.173*A,smooth(.078,.853,s))
 const reach=mix(upper?hi:low,.51*hi+.49*low,shared)-.16*smooth(.78,1,s)
 const back=mix(reach,4.312-.089*A,sin(a))
 const heel=y+side*(.034*w+.131*w*w)
 const top=154.106+side*1.704*cos(a)
 const h=mix(heel,top,smooth(0.,1.,s))
 return [mix(x,width,w),h,mix(z,back,w),ref,step,side]
},[.56,.234,.225],12)
}
// Generate the lining from the corresponding margin in both cases.
// Same indices and attachment points, different return around the teeth.
const liningFirst=m
mouthLining(true)
rememberRow(innerRim,n-innerRim)
n=innerRim;m=liningFirst
mouthLining(false)
// Join opposing vertices of the cheek wall at the same depth instead
// of fanning them from a corner inside the final dental arch.
for(const side of [0,lipSegments*2]){
 const k=innerRim+side
 const tri=(a,b,c)=>{I.set(side?[a,c,b]:[a,b,c],m);m+=3}
 for(let i=0;i<20;i++){
   const a=k+i*spanOral,b=a+spanOral,c=k+(40-i)*spanOral,d=c-spanOral
   if(i)tri(a,b,c)
   if(i<19)tri(c,b,d)
 }
}
// Soften each contact against a shared separating plane, with
// a small tilt to break the bilateral symmetry of the incisors.
const maxSoft=(x,b)=>.5*(x+b+Math.hypot(x-b,.007))
function toothX(x,y,z,s,j,upper){
 const div=upper?[0,.849,1.504,2.126,2.93]:[0,.522,1.046,1.637,2.195,2.94]
 const at=i=>{
   const d=div[i]
   if(!i)return s*(.014*(y-154.28)+.006*(z-7.9)-.004)
   const mid=(upper?7.944:7.60)-.196*d*d
   return d+d*.096*(z-mid)+s*.011*sin(i*4.5)+(y-154.29)*.019*sin(i+.31*s)
 }
 return -s*maxSoft(-maxSoft(x*s,at(j)),-at(j+1))
}
// Model the dental arch with separate crowns. The contact at the
// shoulders is tighter than the embrasures beneath the incisors.
function dentalArches(sculpt){
for(let s of [-1,1]){
 for(let j=0;j<4;j++){
  const x=[.419,1.17,1.803,2.382][j]*s
  const z=8.066-.196*x*x
  const w=[.438,.349,.332,.294][j]
  const incisal=153.811+[0,.119,.146,.213][j]+[-.014,.015,-.024,-.026][j]*s
  const height=[1.162,1.101,1.126,1.015][j]
  grid(48,32,(u,v)=>{
   if(sculpt){
    // Redistribute the rings in arc length. The old power curve put
    // nearly half of the visible face of each incisor in two quads.
    const phi=u*TAU,theta=(v-.5)*(PI-.0001)
    const a=Math.atan2(sgnpow(sin(phi),2.09),sgnpow(cos(phi),1.404))
    const h=Math.atan2(sgnpow(sin(theta),2.37),abs(cos(theta))**1.24)
    const rise=.5*(1+sgnpow(sin(h),.418))
    const t=sgnpow(sin(a),.463)*abs(cos(h))**[.304,.371,.42,.421][j],outer=t*s
    const line=1-.118*smooth(.637,1.,rise)+.043*rise+.009*G(rise-.616,.118)
    const broader=(j===0?.042:j===1?.019:.006)*(1.-smooth(.08,.369,rise))
    const dx=w*t*(line+broader)
    // A flatter mesial angle on each central incisor, a more rounded
    // distal transition through the laterals and one small canine cusp.
    const mesial=max(0,-outer),distal=max(0,outer)
    const bevel=([.016,.038,.029,.034][j]*mesial**2.8+[.063,.084,.091,.062][j]*distal**3.1)
       +(j===2?.116*abs(outer+.134):0)+.019*G(outer-.989,.102)
    const lobes=.0029*cos(10.43*outer+j*.94+.89*s)+.0026*sin(t*6.86+2.1*s+4*j)
    const y=incisal+.004+.005*(j===2)-.013*(j===3)+.017*G(j-1,.29)*s+height*rise+bevel*(1-rise)+
       ((.006+.016*sin(j*1.83+1.4*s))*outer+lobes)*G(rise-.085,.293)
    const land=t+.044*s*sin(rise*4.+.81*j)+.018*sin(12.*rise+2.*s)
    const flutes=(.0061*cos(8.66*land+.57*s+.36*j)+.0041*cos(13*land-.938*s+.29*j))*G(rise-.381,.391)
    const front=.194*sgnpow(cos(a)*cos(h),.712)
    const buccal=front-.355*dx*x-.051*t*t-.037*G(rise,.122)-.061*rise-.102*rise**2-.032*G(rise-.909,.26)
    const depth=z+buccal+flutes+.017*outer+.017*s*cos(j*4.938+.31)+.019*t*sin(j*3.7+.78*s)
    const lean=.017*rise*s-.006*G(rise,.26)*s*(j===0)
    return [.948*toothX(x+dx+lean,y,depth,s,j,true),y,depth,rise,t]
   }
   const a=u*TAU,h=(v-.5)*(PI-.0001)
   const t=sgnpow(sin(a)*cos(h),.463),outer=t*s
   const rise=.5*(1+sgnpow(sin(h),.418))
   const dx=w*t*(1-.149*smooth(.602,1.,rise)+.059*rise)
   // A flatter contact between the centrals, progressively rounder
   // distal corners and a single cusp on the canine.
   const bevel=(.033+.0046*j)*t*t+(.014+.002*j)*outer+
     (j==2?.109*abs(outer+.111):0)+(.035+j*.011)*G(outer-.998,.18)+.009*sin(t*6.86+2.1*s+4.*j)
   const flutes=.0092*(cos(7*t)+.56*cos(10*t-.9*s+j*.955))*G(rise-.341,.346)
   const front=.193*sgnpow(cos(a)*cos(h),.712)
   const buccal=front-.341*dx*x-.066*t*t-.043*G(rise,.129)-.094*rise-.073*rise*rise-.031*G(rise-.91,.266)
   const y=incisal+height*rise+bevel*(1-rise)+(.011+.023*sin(j*1.83+1.4*s))*outer*G(rise-.085,.293)
   const depth=z+buccal+flutes+.017*t*s+.023*s*cos(j*4.938+.31)+.025*t*sin(j*3.7+.78*s)
   return [.948*toothX(x+dx+.021*rise*s,y,depth,s,j,true),y,depth,rise,t]
  },[.945-j*.016,.928-j*.022,.884-j*.022],14,true)
 }
 for(let j=0;j<5;j++){
  const x=[.262,.786,1.339,1.916,2.412][j]*s
  const z=7.631-.204*x*x,w=[.272,.276,.309,.289,.228][j]
  grid(36,24,(u,v)=>{
    const a=u*TAU,h=(v-.5)*(PI-.0001),t=sgnpow(sin(a)*cos(h),.492)
    const rise=.5*(1-sgnpow(sin(h),.417)),dx=w*t
    const edge=154.031-.018*j+.012*sin(j*2+s)-(.021+.012*j)*t*t
    const y=edge-.873*rise,depth=z+.172*sgnpow(cos(a)*cos(h),.71)-.403*dx*x-.031*t*t
    return [.963*toothX(x+dx,y,depth,s,j,false),y,depth,rise,t,1]
  },[.764,.723,.674],15,true)
 }
}
}
const firstCrown=n,crownIndex=m
dentalArches(false)
rememberRow(firstCrown,n-firstCrown)
n=firstCrown;m=crownIndex
dentalArches(true)
// A scalloped gum line sits just inside the row of crowns.
grid(121,12,(u,v)=>{
 const x=(u*2-1)*2.613
 const papilla=G(Math.min(abs(x),abs(abs(x)-.838),abs(abs(x)-1.51),abs(abs(x)-2.09)),.104)
 const y=154.779+.038*abs(x)-.17*papilla+.685*v
 return [.948*x,y,7.944-.197*x*x+.107*sin(v*PI),u,v]
},[.445,.143,.146],13)
// The tongue travels with the jaw but also rises behind the incisors.
grid(72,38,(u,v)=>{
 const a=u*TAU,h=(v-.5)*(PI-.0001)
 const x=1.788*cos(h)*sin(a),s=cos(a)*cos(h)
 const y=153.441+.569*sin(h)-.089*G(x,.217)+.094*s+.025*sin(7.92*x+1.34)
 return [x,y,6.334+1.023*s,u,v,-1]
},[.495,.159,.164],15,true)
// Keep the round mesh for export, modelling views and light tracing.
// The colour pass uses these ring ranges to filter individual fibres.
const bristles=[]
function fineHair(sides,steps){
 const section={v:n,i:m,sides,steps}
 bristles.push(section)
 return ()=>{
   section.end=m
   section.count=(n-section.v)/((sides+1)*(steps+1))
   if(!Number.isInteger(section.count)||section.end-section.i!==sides*steps*6*section.count)throw Error('Facial fibre range')
 }
}
// Arc-shaped lashes. Their roots slide on the same surface as the skin.
// The bristle carries its attachment on the same surface as the
// animated eyelid. Seed the inverse map in upper-face grid cells.
{
 const finishLashes=fineHair(5,10)
 const saved=seed
 function filament(s,high,h,i){
   const row=high?1:-1
   // Groups of neighbouring follicles share an emergence angle.
   // Vary their spacing before curving the fibres towards each other.
   const lane=sin(h*151.6+s*.822+.56*sin(53*h+s*2))
   const scatter=sin(h*65.431-2.21*s)
   h+=h*(1.-h)*((high?.012:.018)*lane+.017*scatter)
   // Splay from uneven groups of follicles instead of a comb of
   // parallel shafts. Preserve the random stream used by the brows.
   const tuft=sin(79*h+2.38*s+1.14*sin(34*h))+.4*sin(176*h-2.7*s)
   h=clamp(h-.018*h*(1-h)*tuft)
   const x=(high?112:119)+(high?164:153)*h
   const [top,low,d]=lids(x,s)
   const phase=sin(16.74*h+2.17*s+.61*lane)
   const edge=(high?-1:1)*((high?1.89:1.46)+(high?3.33:3.04)*(i%3)/3+2.996*rand()+.622*scatter+.362*phase)*d
   // The upper row carries its longest fibres outside the pupil.
   // The shorter lower row is fullest near the centre, with fine,
   // sparsely spaced tips at both corners.
   const density=high?.701+.324*sin(PI*h)+.106*h:.694+.289*sin(PI*h)+.112*h
   const region=high?.158+.489*h+.148*G(h-.747,.256):.236+.097*h+.159*G(h-.521,.384)
   const v=(high?top:low)+edge
   const height=Y(v),z=faceZ(s*x,v)
   const locate=py=>{
     const col=aroundHead*(.5+Math.asin(s*x/spline(skull,py)[0])/TAU)
     const i=Math.floor(col)
     const cut=mix(jawRings[i].cut,jawRings[i+1].cut,col-i)
     return [col,396*(cut-py)/(cut+194)]
   }
   const profile=lidCharts[s>0?1:0].coords(...locate(v))
   const bunch=.71*sin(109*h+s*2)+.47*sin(211*h+2.13*s)
   const length=region*density*((high?.541:.649)+.567*rand()+.111*bunch+.058*scatter+.076*tuft+.056*phase)
   // The inner lower lid rolls out towards the cheek. Short hairs
   // leave it more horizontally and start curving later. Limit the
   // downward turn in that region so the tips clear a raised cheek.
   const roll=1-smooth(.072,.37,h)
   const inset=rand(),lowerStart=-.437+.518*inset+.056*scatter-.042*phase
   const rootAngle=high?-.257+.414*inset+.073*smooth(.5,.94,h)+.064*bunch+.067*tuft:
     lowerStart+roll*(.076+.106*smooth(-.045,-.421,lowerStart))
   const sweep=high? .636+.622*rand()+.181*bunch-.106*tuft:(-.693-.586*rand()-.131*bunch-.069*phase)*(1-.103*roll)
   const clump=sin(TAU*(24.1*h+1.324*h*h+.31*sin(h*44+s))+.52*s)
   // The last lower follicles still point down. A horizontal
   // exit would let their ends fork away from the outer corner.
   const fan=high?-.225+1.459*h-.242*clump+.118*bunch+.256*(rand()-.5)-.144*tuft+.053*phase:
     -.431+1.239*h+.371*(rand()-.5)+.141*bunch-.139*clump-.139*tuft+.126*phase
   const radius=(high?.00568:.00369)*(.702+.636*rand())*density
   const major=length/sweep
   grid(5,10,(u,t)=>{
     const a=rootAngle+sweep*t
     const len=major*(sin(a)-sin(rootAngle))
     const lift=major*(cos(rootAngle)-cos(a))
     const r=radius*(1.-.979*t**1.659)
     const U=r*cos(TAU*u),V=r*sin(TAU*u)
     const run=len-V*sin(a)
     return [s*(X(x)+run*sin(fan)+U*cos(fan)),height+lift+V*cos(a),
       z+run*cos(fan)-U*sin(fan),s*X(x),height,row*z]
   },profile,5,true,s)
 }
 for(const s of [-1,1]){
   for(const high of [true,false]){
     const count=high?147:79
     for(let i=0;i<count;i++)filament(s,high,(i+.831*rand())/count,i)
   }
 }
 finishLashes()
 // Keep the other regions of the groom on their original random stream.
 seed=saved
 for(let i=0;i<1316;i++)rand()
}
// The wet surface extends beneath both lid margins so the upper lid
// can follow an upward gaze without revealing the original iris.
for(const side of [-1,1]){
 grid(164,72,(u,v)=>{
   let x=92+188*u,[high,low,d]=lids(x,side),y=mix(low+6.18*d,high-14.54*d,v)
   let z=faceZ(side*x,y)+.021+.023*d*sin(PI*v)
   // Lacrimal lake and the fleshy fold on its nasal side.
   z+=.063*G(u-.073,.052)*G(v-.438,.247)+.034*G(u-.124,.016)*G(v-.443,.384)
   return [side*X(x),Y(y),z,639+x*side,y,side]
 },white,10,false,side)
}
// Raised guard hairs over the softer brow pigment. The two arches have
// different tails. Keep the random stream for the rest of the model intact.
{
 const finishBrows=fineHair(3,6)
 const keep=seed
 for(let s of [-1,1]){
  let arch=[[65,515,8],[110,501,23],[180,485,25],[250,469,26],[285,463,24],[316,468,17],[351,488,3]]
  for(let i=0;i<272;i++){
   let x=69+rand()*265,h=rand()*2-1,fan=smooth(58,147,x),length=8+24*rand()
   let rise=(1-fan)*(length*.83-h*6)+fan*(6+h*8),sweep=length*mix(.26+.139*h,1.,fan),lift=.009+.031*rand()
   tube(t=>{
    let a=x+t*sweep,[v,w]=spline(arch,a)
    v+=s*(1.7+4*smooth(241,330,a))+.85*h*w+rise*(.38-t)-(2.7+1.81*h)*sin(t*PI)
    return [s*X(a),Y(v),faceZ(a,v)+lift*sin(PI*t)+.001]
   },t=>.00378*(.29+.71*smooth(0,.22,t))*(1-.91*t*t),mul(hair,1.13+rand()*1.48),5,6,3)
  }
 }
 finishBrows()
 seed=keep
}
weight=0;bone=head;secondary=0
// Rigid hairs carry an RGB swatch and 21 samples of position and
// radius. The renderer rasterises them as filtered fibres like the
// moving lengths. Even the tips are continuous below pixel scale.
const fringe=[],rootSteps=20
function rootFibre(path,r,c){
 fringe.push(...c,rootSteps)
 for(let j=0;j<=rootSteps;j++){
   const t=j/rootSteps
   fringe.push(...path(t),r(t))
 }
}
function rootLock(pts,r,c){
 const spine=pts.map((p,j)=>[j,...p])
 rootFibre(t=>spline(spine,t*(spine.length-1)),r,c)
}
// The short undergrowth stays on the skull. The long, free lengths use the guide solver.
const hairline=[[0,94],[.19,91],[.32,99],[.48,125],[.78,202],[1,300],[1.16,377],[1.31,511],[1.384,524],[1.495,504],[1.574,496],[1.64,523],[1.741,607],[1.83,669],[2.08,811],[2.4,879],[3.15,960]]
function scalp(a,v,b){
 let [w,z,s,rear]=spline(skull,v),x=sin(a)*w,front=cos(a),h=front>0?faceZ(x,v,[w,z,s,rear]):s+(s-rear)*front
 return [X(x)*(1+b/7.4),Y(v)+b*(580-v)/770,h+b*front]
}
grid(156,78,(u,t)=>{
 let a=(u-.5)*TAU
 const rise=7*sin(14*a)+4*sin(33*a+.86)+2*sin(96*a+1.4)-13*G(a+.221,.102)
 let edge=spline(hairline,abs(a))[0]+(sin(41*a)*4+sin(97*a)*5+sin(28*a)*8)*smooth(.47,1.6,abs(a))
 edge+=(rise-17+6*cos(23*a))*(1.-smooth(.341,.773,abs(a)))
 return scalp(a,mix(edge,-194,t),.014+.089*sin(PI*t))
},hair,23,true)
for(let i=0;i<911;i++){
 let start=(rand()-.5)*3, v0=spline(hairline,abs(start))[0]+rand()*42-21
 let root=rand()*.23+.1,phase=rand()*6.28
 let pts=Array.from({length:10},(_,j)=>{
 let t=j/9
 return scalp(start+(start>-.12?1:-1)*.33*t+.033*sin(t*6+phase),v0-t*185-22*(1-smooth(.12,.53,abs(start))),root*sin(t*PI)+.02)
 })
 const fine=smooth(.934,1.2,abs(start))*(1-smooth(1.682,1.951,abs(start)))
 rootLock(pts,t=>(.012-.0083*fine)*smooth(0,.16+.17*fine,t),mul(hair,.66+rand()*.9))
}
// Short transitional hairs turn outward from the actual hairline and
// disappear under the curtain. They stop well above the eyebrows.
let oldSeed=seed
for(let side of [-1,1])for(let i=0;i<512;i++){
 const f=rand(),h=rand(),d=rand(),w=rand()
 const a0=-.23+side*f*(side<0?.72:1.23), y0=spline(hairline,abs(a0))[0]+h*37-23+16*sin(34*a0)
 const pts=[]
 for(let j=0;j<7;j++){
  let t=j/6
  let a=a0+side*t*(.26+.27*d)
  pts.push(scalp(a,y0-76*t+54*t*t,.024+(.16+w*.23)*sin(PI*t)))
 }
 rootLock(pts,t=>(.005+d*.004)*(.48+.52*sin(t*PI)),mul(hair,.75+w))
}
// Trace the uneven leading edge with groups that grow down the
// forehead before they turn into the curtain. Short bends sit below
// the simulated lengths and the last few fibres carry the part across.
for(let i=0;i<42;i++){
  const center=(i+.47*rand())/41*1.26-.64
  const side=center>-.104?1:-1
  const out=.047+rand()*.055,depth=rand(),r=rand()
  const phase=TAU*rand(),height=12*sin(16*center)+8.*cos(33*center+1.5)
  const offset=.035*cos(phase)+.14*side
  const shelf=.16+.43*depth
  for(let j=0;j<5+(i%6);j++){
    const p=rand()-.5,k=rand()
    const a=center+p*out
    const root=spline(hairline,abs(a))[0]-35+height+21*p
    const gain=.79+.33*k,swirl=TAU*rand()
    const travel=(69+90*r+.47*height)*gain
    const width=.0018+.0026*rand()
    const path=t=>{
      const bow=sin(PI*t)
      const x=a+t*t*offset+bow*(.036*sin(phase+4*t)+.018*p+.012*cos(swirl+5*t))
      const y=root+travel*t+(9.+14.*p)*bow
      const lift=-.046+.072*t+shelf*(.6+.36*k)*bow
      return scalp(x,y,lift)
    }
    rootFibre(path,t=>width*smooth(.0,.26,t)*(1-.955*smooth(.4,1.,t)),mul(hair,.79+1.22*rand()))
  }
}
seed=oldSeed
// Fine hair beneath the moving lengths. Each half follows the curvature of
// the parietal bone from an off-centre part towards the top of the ear.
function crown(s,u,t,d=0){
 let phi=1.003-2.743*u-.127*t-.147*t*t-.05*(1-smooth(0,.126,u))*(1-smooth(.35,.65,t))
 const r=cos(phi),q=sin(phi)
 const az=10.63*q-1.14
 const seam=-1.84+.16*(7.6-az)+.067*sin(az*1.23)+.012*cos(az*6.41)
 const part=seam/7.46
 const h=1.64-.112*G(phi-.54,.42)+.112*G(phi+.43,.83)
 const a=mix(part,s*h,t)
 const flow=.032*sin(phi*28+1.24*t)+.021*cos(phi*47-3.4*t)+.017*sin(phi*64+1.9*t)
 const crest=1-exp(-13*t)
 // At the end of the part the two banks merge. Ease the radial
 // derivatives too so a highlight can travel across the central whorl.
 const join=smooth(.338,.451,u)*exp(-t*t*38)
 const lift=.014+(.039+flow*.148)*mix(crest,1.,join)*(1.-smooth(.44,.92,t))
 const k=1.+lift+d*.104
 let y=162.59+11.28*k*r*cos(a)
 let x=7.46*k*sin(a)
 let z=-1.14+10.63*k*q*cos(a)-1.32*t*t
 // End below the first rows of follicles, not in a square edge over the brow.
 const tuck=1.-smooth(0.,.091,u)
 z-=.26*tuck
 x*=1.-.048*tuck
 return [x,y,z,u,t,s]
}
// Match the root bed to the same frontal sections used by the skull.
// Cache a small field of radial offsets. The undercoat and its thousands
// of fine filaments sample this field with identical coordinates.
// Rays start inside the cranium. Use the scan profile on both
// hemispheres so that a lock can cross the temple without clipping
// into a wider section of the skull or lifting away from the hairline.
function skullRay(x,y,z,lo,hi){
 for(let k=0;k<13;k++){
   const radius=(lo+hi)*.5,v=580-radius*y*62,xx=x*radius*62
   if(v< -194){hi=radius;continue}
   const section=spline(skull,v),w=section[0]
   if(abs(xx)>w){hi=radius;continue}
   const d=z*radius-.49
   const outside=d<section[2]?d<section[2]-(section[2]-section[3])*sqrt(max(0,1-(xx/w)**2)):d>faceZ(xx,v,section)
   if(outside)hi=radius
   else lo=radius
 }
 return (lo+hi)*.5
}
// Mirror at the sagittal plane. 1.25 degrees per sample.
const cranialField=new Float32Array(145*73)
for(let j=0;j<=72;j++){
 const el=PI*j/144,c=cos(el),s=sin(el)
 for(let i=0;i<=144;i++){
   const az=PI*i/144
   cranialField[j*145+i]=skullRay(c*sin(az),s,c*cos(az),5.,14.52)
 }
}
const bedCols=160,bedRows=79
const socketLift=[-1,1].map(s=>{
 const result=new Float32Array((bedCols+1)*(bedRows+1))
 for(let i=0;i<=bedCols;i++)for(let j=0;j<=bedRows;j++){
   const u=i/bedCols,t=j/bedRows
   const [x,y,z]=crown(s,u,t)
   if(z< -10.32||y<161.62)continue
   const dy=y-161,dz=z+.49,r=hypot(x,dy,dz)
   const b=skullRay(x,dy,dz,.76,1.31)
   const fan=0.169+.081*sin(PI*t)+.029*cos(u*58+t*3)
   const pad=0.091+fan*smooth(.0,.19,t)-.26*(1.-smooth(0,.076,u))
   const lift=(b-1)*r+pad
   const vanish=smooth(-10.32,-7.113,z)*smooth(161.62,164.46,y)*smooth(0.856,0.68,t)
   result[i*(bedRows+1)+j]=.5*(lift+sqrt(lift*lift+.0121))*vanish/r
 }
 return result
})
function undercoat(s,u,t,d=0){
 const [x,y,z]=crown(s,u,t,d)
 const q=clamp(u)*bedCols,p=clamp(t)*bedRows,i=min(bedCols-1,q|0),j=min(bedRows-1,p|0)
 const f=socketLift[+(s>0)],a=i*(bedRows+1)+j,b=a+bedRows+1
 const k=1+mix(mix(f[a],f[a+1],p-j),mix(f[b],f[b+1],p-j),q-i)
 // Recess the last rows into the temporal bone above the helix. They
 // should enter below the combed roots, not cut the top of the ear.
 const nearEar=smooth(-5.21,-2.56,z)*smooth(166.52,162.59,y)
 const tuck=nearEar*smooth(.768,.982,t)
 const pad=.117*smooth(0.,.071,u)*smooth(.36,.16,u)*smooth(.37,0,t)
 const sweep=smooth(-5.4,-10.11,z)*smooth(167.11,161.2,y)
 return [x*(k-.177*tuck-.111*sweep),161+(y-161)*k+pad+.469*tuck,-.49+(z+.49)*(k-.154*sweep)+.76*pad,u,t,s]
}
// Comb the neck hairs from the actual soft-tissue surface. The skull
// sections stop above the nape, so projecting onto them here leaves a
// hard floating edge. Read the final, relaxed lower rows instead.
function napeSample(col,row,d){
 const u=col+aroundHead*(col<0),i=Math.floor(u),j=Math.floor(row)
 const w=aroundHead+1,k=16*(underJaw+j*w+i)
 const B=k+16*w
 const s=a=>mix(mix(V[k+a],V[k+a+16],u-i),mix(V[B+a],V[B+a+16],u-i),row-j)
 return [s(0)+d*s(4),s(1)+d*s(5),s(2)+d*s(6)]
}
function shortNape(){
 const saved=seed
 for(let side of [-1,1])for(let j=0;j<102;j++){
   const gutter=(j+.91*rand())/102
   const u=94*gutter
   const wave=.538*sin(.316*u)+.92*sin(.143*u+side)+.28*cos(.217*u+side)
   const fence=54.79+.086*u+.088*max(0,u-52)+.154*max(0,u-78)
   const root=fence+wave-.074-1.186*G(u-37,13)
   const reach=1.27+rand()*2.1+1.28*G(u-76,13)
   const h=.039+.109*rand(),r=rand(),angle=rand()*TAU
   const width=1.09+1.56*r,fan=.092+.31*rand(),lo=.6+rand()*.41
   for(let hairNo=0;hairNo<5+(j%5);hairNo++){
     const a=u+(rand()-.5)*width,g=rand(),p=rand()-.5
     const start=root-reach*(.076+g*.96)+p
     const rad=.0016+.00236*rand(),rim=h+.063*rand()
     const path=t=>{
       const arm=sin(PI*t)
       const col=side*(a*(1.-fan*t)+arm*(1.33*sin(angle+4.*t)+p*3.06))
       const row=mix(start,fence+5.+3.04*r,t)
       const lift=-.061+.24*t+rim*arm+.038*sin(4.8*t+angle)*arm
       return napeSample(col,row,lift)
     }
     rootFibre(path,t=>rad*smooth(.0,.284,t)*(1.-.942*t**3.16),mul(hair,(.943+.81*g+.91*r)*lo))
   }
 }
 // A few shorter groups escape the clasp. Each group fans forwards
 // from one small patch, turning up a little at the tips.
 for(let side of [-1,1])for(let j=0;j<18;j++){
   const u=[8.7,23.54,30.88,41.31,67.3,52.8,71.6][j%7]+7.63*rand()+1.82*side,g=rand(),q=rand(),w=rand(),a=rand()*TAU
   const row=56.2+.093*u+.088*max(0,u-53)-.41*G(u-43,18)
   const length=.573+2.54*q+.761*sin(.234*u)+1.04*G(u-35,15),fan=11.64+26.33*w+14.06*G(u-67,15)
   const rim=.076+.236*rand(),curl=.61+rand()*1.76
   for(let n=0;n<3+j%4;++n){
     const i=u+.88*(rand()-.5),height=rand()-.5,r=rand()
     const path=t=>{
       const tip=t*(.4+1.26*t),bend=sin(5.73*t+a)
       const col=side*(i+(fan+2.52*height)*t+2.46*curl*t*sin(4.96*t+a)+5.13*(r-.5)*tip)
       const y=row-length*t-(1.23+1.23*g)*sin(PI*t)+height*tip+t*curl*(bend+.112)
       return napeSample(col,y,.062+rim*(sin(PI*t)+.324*t)+.078*bend*t+.153*r*t)
     }
     rootFibre(path,t=>(.00134+.00167*r)*smooth(.0,.138,t)*(1.-.986*t**2),mul(hair,1.63+.927*g+1.22*q))
   }
 }
 seed=saved
}
shortNape()
const savedSeed=seed
const hairCount=()=>fringe.length/((rootSteps+2)*4)
progress('Combing hair')
// Very fine vellus hairs follow the roll of cartilage. Samples
// use its own vertex normals so either ear can be sculpted separately.
{
 const bookmark=seed
 for(const {side,base,segments} of rimBeds){
   for(let j=0;j<363;j++){
     const idx=Math.floor((j+rand())*segments/363),y=(1+Math.floor(11*rand()))*segments
     const p=(base+y+idx)*16,other=(base+y+(idx+1)%segments)*16
     const t=rand(),a=rand(),phase=rand()*TAU
     const xyz=[0,1,2]
     const origin=xyz.map(k=>mix(V[p+k],V[other+k],t))
     if(origin[2]>.57||origin[1]<157.77)continue
     const normal=unit(xyz.map(k=>mix(V[p+k+4],V[other+k+4],t)))
     const tangent=unit(xyz.map(k=>V[other+k]-V[p+k]))
     const curl=unit(cross(normal,tangent))
     const reach=.029+.115*a*a,turn=.46*(rand()-.47),f=.21+.69*rand()
     const r=.00049+.00067*rand(),lift=.193+.413*rand()
     const path=u=>{
       const height=reach*lift*(u-.31*u*u)-.0031
       const bias=reach*(turn*u+.079*sin(phase+u*4.21))
       const length=reach*u*(.61+f*.327)
       return xyz.map(k=>origin[k]+height*normal[k]+length*tangent[k]+bias*curl[k])
     }
     rootFibre(path,u=>r*smooth(0,.12,u)*(1.-.98*u*u),mul([.842,.6,.368],.782+.491*rand()))
   }
 }
 seed=bookmark
}
const looseCap={v:n,i:m,roots:hairCount(),temples:[]}
for(let s of [-1,1])grid(194,73,(u,t)=>undercoat(s,u,t),hair,22,false,-s)
looseCap.end=m
looseCap.verts=n-looseCap.v
for(let s of [-1,1]){
 for(let i=0;i<971;i++){
   const lane=rand()**1.64,phase=rand()*TAU,len=.38+.602*rand(),width=.003+.0072*rand(),loft=.028+.075*rand()
   // The part opens into a fan. Rows near the nape originate
   // progressively lower so there is no transverse band under the fall.
   const rear=smooth(.369,.477,lane)
   const radial=clamp((lane-.371)/.63),pitch=radial*1.436
   const base=mix(lane,.386+.226*radial**1.9+.047*sin(phase*2.16),rear)
   const angle=.011*sin(phase*4.89)
   const p=t=>{
     const lift=.018+loft*sin(t*PI)
     const u=base+.0047*sin(phase+t*7.33)+.031*t+.013*cos(phase*3.12)*sin(4.7*t)+rear*sin(pitch)*.48*len*t
     const out=angle+t*len*mix(1.,cos(pitch)*.87,rear)
     return undercoat(s,u,out,lift).slice(0,3)
   }
   rootFibre(p,t=>width*(1-t**4)*(.43+.57*smooth(0.,.12,t)),mul(hair,.85+.81*rand()))
 }
 // Short growth crosses and breaks the two banks of the part. Individual
 // roots can straddle the part by a millimetre and bend into the other bank.
 const follicleSeed=seed
 for(let i=0;i<627;i++){
   const zone=.011+.409*rand(),v=rand(),phase=rand()*TAU
   const root=rand()**1.56*.126-.049-.193*(v>.921)
   const width=.0019+rand()*.0035,travel=.123+.196*rand()
   const lift=.052+.237*rand()**2.34
   const tilt=.019*sin(phase)+.038*(zone-.199)+.043*smooth(.311,.433,zone)
   const p=t=>{
     let [x,y,z]=undercoat(s,zone+t*tilt+.0039*sin(phase+6.4*t),t*travel,.009+lift*sin(PI*t)**1.17-.037*t)
     return [x+s*root*(1-t)**2,y,z]
   }
   rootFibre(p,t=>width*(.83+.21*sin(PI*t))*(1-t**4),mul(hair,.97+.96*v))
 }
 // Soft interlocked ends around the whorl. The crossing roots turn
 // out of the part and follow the long layer over the occiput.
 for(let i=0;i<369;i++){
   const q=rand(),f=rand(),h=rand(),r=rand(),phase=TAU*rand()
   const heading=1.47*q+.061*sin(27.1*q)
   const u=.331+.053*q+.042*r+.023*sin(phase)+.053*s*(.5-q)
   const distance=.172+.432*h,roll=.115+.39*f**1.37
   const p=t=>{
     const along=u+sin(heading)*.5*t*distance+.0051*sin(phase+5.43*t)
     const away=(cos(heading)+s*.176)*t*distance+.015*sin(t*6.47+phase)
     const lift=roll*sin(PI*t)**.816+.027-.088*t*t
     const [x,y,z]=undercoat(s,along,abs(away),lift)
     return [x-s*(.286+.233*f)*(1.-t)**3+.264*sin(t*4.12)*sin(phase),y,z]
   }
   rootFibre(p,t=>(.0024+.0047*h)*(.472+.528*sin(PI*t))*(1-t**4),mul(hair,.892+1.04*r))
 }
 seed=follicleSeed

 // The top layer rarely lies completely flat. Grow a few loose hairs
 // between the combed groups, without changing the part or its width.
 // They lift gradually, cross a bank and are gathered back into the wave.
 const freeSeed=seed
 for(let id=0;id<191;id++){
   const R=rand(),G=rand(),Q=rand(),P=rand(),A=rand(),B=rand()
   const v=.027+R*.493
   const yaw=1.19*smooth(.28,.492,v)+(.109+.119*G)*(R-.44)
   const l=(.313+.557*Q)
   const lift=0.584+0.849*G*G
   const radius=0.0022+0.0028*P
   const tip=id%4===2
   const half=.27+.61*B
   const path=t=>{
     const bend=sin(PI*t)
     const along=t*l
     const sweep=sin((1.7+2*P)*t+Q*5.26)
     const layer=.016+.164*B+.119*along
     const u=v+.52*sin(yaw)*along+.0067*bend*sweep+.021*sin(t*4.68+R*TAU)*bend
     const out=.019*P+cos(yaw)*along+.026*sweep*bend
     const [X,Y,Z]=undercoat(s,u,out,layer)
     const lag=sin(PI*(t+.16*bend*sin(B*TAU)))
     const up=mix(lag,1.042-.441*(1.-t),tip?.597:0)
     const d=lift*up*.977-0.232*t+.106*sweep*bend
     const a=d/hypot(X,Y-161,Z+.49)
     return [X*(1+a)+s*bend*(.062*sin(t*10.4+G*TAU)+.347*(A-.5)),Y+(Y-161)*a,Z+(Z+.49)*a+.129*bend*sin(8.6*t+Q*TAU)]
   }
   rootFibre(path,t=>radius*(1.-.82*t**(3.+half))*(.43+.57*smooth(.0,.18,t)),mul(hair,.921+.975*A))
 }
 seed=freeSeed
 // Fine transitional hairs start under the part and fill the join
 // between the wisps, frontal roots and combed upper layers.
 const bridgeSeed=seed
 for(let i=0;i<423;i++){
   const v=rand(),lean=rand(),u=.09*rand()-.012
   const x0=-.24+s*(.43*v+.094*rand()),start=spline(hairline,abs(x0))[0]+rand()*17-8
   const off=.018+.261*rand(),length=.26+.38*lean,width=.002+.0037*rand()
   const wave=.024*rand(),sway=TAU*rand()
   const path=t=>{
     const a=x0+s*(length*t+wave*sin(sway+5*t))
     const y=start-87*t+119*t*t-11*sin(t*PI)+u*183-14+sin(sway)*23*t
     return scalp(a,y,off*sin(t*PI)+.006+.22*t*t)
   }
   rootFibre(path,t=>width*(.63+sin(PI*t)*.37)*(1-.855*t**4),mul(hair,.88+1.09*lean))
 }
 seed=bridgeSeed
 // A short layer that hooks behind the ear. The roots fan across
 // the temple and overlap the long locks before turning over the helix.
 for(let i=0;i<491;i++){
   const q=rand(),f=rand(),w=rand(),c=.148*sin(16*q)+.29*rand()-.43*w*w,r=.003+.009*rand()
   // Vary the exits along the actual temporal hairline. Rooting
   // this section on a straight chord leaves a blunt mark in profile.
   const a=.99+.12*f-.51*q-.074*w+.045*sin(13.41*q)
   const v=spline(hairline,a)[0]-14+35*w*w+16*(f-.5)
   const first=scalp(s*a,v,.003)
   const pts=[
     first,
     scalp(s*(a+.099+.053*f),v+15-42*q,.129+.104*w),
     [s*(6.92+.53*f),163.19+q*3.64+c,4.18-2.01*q],
     [s*(7.17+.57*f),161.83+q*3.43+c,2.486-1.92*q],
     [s*(7.15+.58*f),162.19+q*2.55+c,.571-1.71*q],
     [s*(7.34+.47*f),162.03+q*1.69+c,-1.11-q*1.59],
     [s*(7.06+.73*f),160.35+q*1.73+c,-2.54-1.38*q],
     [s*(6.57+.66*f),157.36+q*1.74+c,-3.31-1.53*q],
     [s*(6.41+.83*f),154.61+w*3,-4.48-1.24*q]]
   rootLock(pts,t=>r*smooth(0,.177+.067*f,t)*(1.-.94*t**3),mul(hair,.74+.69*w))
 }
 // The hairline behind the lobe is a curve of short roots with
 // many different exits. Split sections hug the mastoid, then turn
 // down towards the nape. Small, warm hairs soften the transition.
 for(let i=0;i<322;i++){
   const f=rand(),layer=rand(),sway=rand(),k=rand()
   // Anchor on the temporal hairline. The taper follows gravity behind
   // the ear. Sampling the skull below the mastoid would drag the ends
   // forwards under the jaw as the section of the head narrows.
   const a=1.48+.84*f
   const v=min(874,spline(hairline,a)[0]+62*k*k+13*sway-35)
   const arc=.084+.163*layer
   const crown=.118+.273*sway
   const start=scalp(s*a,v,.003)
   const high=scalp(s*(a+arc),v-82+58*f,crown)
   const mid=scalp(s*(a+1.29*arc),v-59+41*f,crown+.185)
   const dz=.67+.98*(1-f)+.48*layer
   const pts=[start,scalp(s*(a+arc*.47),v-63+29*f,.049+.114*layer),
     high,mid,
     [mid[0]-s*f*.52,mid[1]-.91-.43*f,mid[2]-.49*dz],
     [mid[0]-s*(.27+.73*f),mid[1]-1.63-.75*k-.74*f,mid[2]-dz]]
   rootLock(pts,t=>(.0026+.0053*sway)*smooth(0,.214,t)*(1.-.99*t*t),mul(hair,1.+1.38*k))
 }
 // A shallow sweep above the ear unites the combed and free styles.
 // Root spacing is measured on the same surface as the new ear.
 const start=hairCount(),sideSeed=seed
 const temple=temporalSurface(s)
 function atTemple(y,z,lift){
   return [s*(temple.at(y,z)[0]+lift),y,z]
 }
 const lowEdge=z=>161.447+.613*smooth(1.838,-.234,z)+1.986*smooth(1.396,3.827,z)+.047*s
 for(let j=0;j<89;j++){
   const q=rand(),a=rand(),v=rand(),sw=rand()
   const z0=1.764+1.58*q+.117*sin(13.48*q)
   const root=.593*v-.112+.104*cos(9*q)+.036*s+.276*(rand()-.51)
   const length=1.363+1.98*a+.589*q
   const lift=.017+.134*sw+.063*a
   for(let k=0;k<5+j%5;k++){
     const phase=TAU*rand(),jitter=rand()-.5,thick=.00181+.00196*rand(),lag=.196*(rand()-.5)
     const z1=z0+.219*(rand()-.5)
     const distance=length+.376*jitter,offset=root+.192*jitter
     rootFibre(t=>{
       const f=t*(.866+.134*t)
       const z=z1-distance*f-.014*sin(9*t+phase)
       const y=lowEdge(z)+offset+(.129-.324*v)*f-.167*f**3+lag*f+.021*sin(6.32*f+phase)
       const depth=lift*smooth(0.,.76,t)+.076*sin(PI*t)+.039*jitter*t+.011*sin(6.51*t+phase)-.018
       return atTemple(y,z,depth)
     },t=>thick*smooth(.021,.329,t)*(1.-.996*t**3.17),mul(hair,1.114+1.113*rand()+.684*q*q))
   }
 }
 // Curved sections break away from the comb near the top of the
 // sideburn. The soft layer is shortest toward the cheekbone.
 for(let j=0;j<56;j++){
   const u=(j+.59*rand())/56,r=rand(),f=rand(),sw=rand()
   const z0=1.958+1.093*u+.092*sin(19*u)+.046*s
   const y0=lowEdge(z0)+.239+.547*r+.097*cos(11*u)
   const long=rand()**2
   const y1=160.491-.329*G(u-.246,.316)+1.121*(u-.272)**2-.53*long+.512*(rand()-.51)+.064*s
   const reach=1.847+.76*u+.074*sin(18*u)+.233*f
   const bend=.073+.102*rand()+.065*sin(10*u)
   const turn=.966+.394*sw+.07*s
   const bulge=.054+.135*f
   for(let i=0;i<3+j%4;i++){
     const density=rand(),phase=rand()*TAU,w=.00135+.001967*rand()
     const offset=(rand()-.46)*.153,low=y1-.437*(rand()-.514)
     const spread=(rand()-.49)*.241,initY=y0+.234*rand()
     const lag=(rand()-.499)*.262
     const high=z0+offset,tip=reach+spread+.11*long
     rootFibre(t=>{
       const y=mix(initY,low,t)+.095*sin(PI*t+.42*u)+.119*(1.-t)*lag+.01*sin(10.843*t+phase)
       const z=mix(high,tip,t)-bend*sin(PI*t)+.035*sin(9*t+lag*2.8)+.079*lag*sin(t*PI*1.38)+turn*(t**2.29-t)+.012*sin(8.015*t+phase)
       const lift=bulge*sin(PI*t)+.129*long*t+.031*density+.011*sin(6.57*t+phase)-.007
       return atTemple(y,z,lift)
     },t=>w*smooth(0.,.224,t)*(1.-.987*t**1.714),mul(hair,1.29+1.47*rand()+.412*u+.654*long))
   }
 }
 // The lightest down follows the same direction and fades past
 // the main edge of the hairline.
 for(let i=0;i<318;i++){
   const q=rand(),h=rand(),d=rand(),z0=1.657+1.416*q+.143*sin(13*q)
   const y0=lowEdge(z0)+.214-(.74+.52*G(q-.317,.297))*h*h+.115*rand()+.054*s
   const a=.061+.293*rand(),b=.198+.461*d+.071*q
   const scatter=rand()-.41,rad=.00104+.00169*rand()
   rootFibre(t=>{
     let z=z0+t*(.13*scatter-a)-.054*sin(t*3.71)
     let y=y0-b*t+.061*t*t
     return atTemple(y,z,.024*sin(PI*t)+.038*d*t-.005)
   },t=>rad*smooth(.012,.254,t)*(1-.984*t*t),mul(hair,1.671+2.56*rand()))
 }
 // Blend the two growth directions along the temple. A few
 // sections roll forwards before curling back into the swept hair.
 for(let j=0;j<78;j++){
    const q=(j+rand())/78,angle=TAU*rand(),v=rand(),g=rand()
    const first=1.696+1.386*q+.062*s+.092*cos(12.81*q)
    const startY=lowEdge(first)+.162+.33*g
    const fall=.317+1.028*v+.128*G(q-.42,.25)
    const slant=.054+.388*g+.048*sin(17.01*q)
    const turn=.082+.211*rand()-.063*q
    const bow=.036+.149*rand()**2
    for(let a=0;a<2+j%4;a++){
       const f=rand()-.5,begin=first+.134*f,drift=rand()-.5
       const length=fall*(.736+.521*rand()),w=.001095+.00147*rand()
       rootFibre(t=>{
          const roll=sin(Math.PI*t)
          const y=startY+.122*drift-length*t-.089*roll-.029*sin(angle+6.47*t)
          const z=begin-t*(slant+.11*f)+(.245+.142*drift)*t*t-turn*roll+.052*sin(6.11*t+angle)
          const depth=-.009+bow*roll+.032*g*t+.016*sin(angle+5.712*t)
          return atTemple(y,z,depth)
       },t=>w*smooth(.01,.19,t)*(1.-.989*t**1.85),mul(hair,1.31+2.137*rand()))
    }
 }
 // Isolated, short hairs fade out of the less dense areas. Keep
 // them near the face so they cast short, soft shadows.
 for(let j=0;j<237;j++){
    const a=rand(),b=rand(),c=rand(),theta=rand()*TAU
    const z0=1.36+1.71*a+.076*s
    const y0=lowEdge(z0)+.21-1.173*b-.382*G(a-.53,.31)
    const len=.113+c*.59
    const r=.00094+.00116*rand()
    rootFibre(t=>{
       const z=z0+len*(.26*sin(theta)*t-.33*sin(t*PI*.933))
       const y=y0-len*(.89+.075*cos(theta))*t
       return atTemple(y,z,.022*sin(PI*t)+.024*t-.007)
    },t=>r*smooth(0.,.26,t)*(1.-.986*t*t),mul(hair,1.28+2.96*rand()))
 }
 looseCap.temples.push([start,hairCount()-start])
 seed=sideSeed
 // Hold the random streams on the two sides independent.
 for(let i=0;i<488;i++)rand()
}
seed=savedSeed
for(let s of [-1,1]){
 // The post and the jump ring stay with the ear. The hoop hangs
 // from a hinge clear of the stone and follows its own swing bone.
 const post=[s*7.458,157.378,.55],alloy=28,crystal=29
 const seat=(dx,dy,dz)=>[post[0]+s*dx,post[1]+dy,post[2]+dz]
 const trim=[.936,.718,.478],teal=[.133,.647,.718]
 const bead=(x,r,w,col=trim)=>tube(t=>seat(x,r*cos(t*TAU),r*sin(t*TAU)),w,col,alloy,56,11)
 ell(seat(-.018,0,0),[.142,.196,.196],trim,alloy,36,18,.674)
 bead(.061,.189,.019)
 bead(.093,.167,.032)
 bead(.115,.143,.0095,carbon)
 bead(.139,.13,.012)
 grid(12,5,(u,v)=>{
   const j=Math.round(v*5),a=u*TAU+(j===2||j===4?PI/12:0)
   const r=[.123,.129,.121,.099,.073,.002][j]
   return seat([.098,.139,.163,.182,.207,.207][j],r*cos(a),r*sin(a))
 },teal,crystal,true,s)
 for(let a=0;a<4;a++){
   const k=TAU*(a+.5)/4
   ell(seat(.157,.096*cos(k),.096*sin(k)),[.033,.017,.017],trim,alloy,12,8)
 }
 const pivot=seat(.265,-.384,0)
 const axis=(x,y,z)=>[pivot[0]+s*x,pivot[1]+y,pivot[2]+z]
 // The fixed bail rolls out from under the bezel. A steel pin
 // passes through both cheeks and the eye of the moving link.
 for(let f of [-1,1]){
   line([seat(.07,-.136,f*.092),seat(.152,-.224,f*.088),seat(.23,-.296,f*.067),axis(0,0,f*.062)],t=>.048-.018*sin(t*PI),trim,alloy,24,12)
   ell(axis(0,0,f*.066),[.066,.064,.027],trim,alloy,18,10)
   ell(axis(0,0,f*.091),[.033,.032,.009],carbon,alloy,14,8)
 }
 tube(t=>axis(0,0,.204*(t-.5)),.024,silver,alloy,6,14)
 bone=s<0?59:60
 tube(t=>axis(.058*sin(t*TAU),.058*cos(t*TAU),0),.031,trim,alloy,36,10)
 const wire=t=>axis(.258*cos(t*TAU),.791*(sin(t*TAU)-1.)-.102,.53*cos(t*TAU))
 tube(wire,t=>.035+.032*G(t-.75,.147),trim,alloy,144,16)
 for(let f of [-1,1])for(let t of [.044,.055,.068]){
   tube(u=>wire(.75+f*(t+.0041*(u*2-1))),u=>.062+.016*sin(PI*u),t===.055?carbon:trim,alloy,8,12)
 }
 ell(axis(0,-1.694,0),[.135,.103,.133],trim,alloy,30,20,.725)
 ring(axis(0,-1.751,0),.133,.133,.025,trim,alloy,0,32)
 grid(10,5,(u,v)=>{
   const j=Math.round(v*5),a=u*TAU+(j===2||j===4?PI/10:0)
   const r=[.002,.099,.153,.154,.126,.088][j]
   return axis(r*sin(a),[-2.099,-2.037,-1.929,-1.9,-1.815,-1.758][j],r*cos(a))
 },teal,crystal,true,s)
 for(let j=0;j<4;j++){
   const a=j*PI/2+.354
   tube(t=>axis((.112+.049*sin(PI*t))*cos(a),-1.749-.234*t,(.112+.049*sin(PI*t))*sin(a)),t=>.019+.009*t,trim,alloy,16,8)
   ell(axis(.128*cos(a),-1.977,.128*sin(a)),[.031,.046,.03],trim,alloy,16,9)
 }
 bone=head
}
const common={v:n,i:m,looseCap,skin:innerRim}
// Both patterns are cut around the same body. Preserve the global
// indices used by the joints, sew lines and measurement stations.
function joinPattern(part,eva){
 const dst=+eva,offset=n-1,base=guideData.length/4-11
 const {verts,idx,links,rows,seams,guides}=part
 V.set(verts,n*16)
 for(let i=0;i<idx.length;i++)idx[i]+=offset
 I.set(idx,m)
 for(let i=0;i<links.length;i++)if(links[i])links[i]+=offset
 adjacent.set(links,n*4)
 for(const row of rows)row.start+=offset
 stations[dst]=rows
 for(let i=0;i<seams.length;i+=4)seams[i]+=offset
 stitchData[dst]=seams
 // The first eleven four-vectors are shared headers. Sleeve lookup
 // subtracts a base vertex to get the matching four-vector index.
 const side=eva?0:2,clasp=eva?4:16
 for(let i=clasp;i<clasp+12;i++)guideData[i]=guides[i]
 for(let i=side;i<side+2;i++){
   const h=4*(7+i)
   guideData[i]=guides[i]+offset-base
   guideData[h]=guides[h]+offset
   guideData[h+1]=guides[h+1]+offset
   guideData[h+2]=guides[h+2]
   guideData[h+3]=guides[h+3]
 }
 for(let i=44;i<guides.length;i++)guideData.push(guides[i])
 drape=part.drape
 n+=verts.length/16
 m+=idx.length
}
if(job==='Mira'){
 progress('Tailoring suits')
 self.onmessage=({data})=>finish(data)
}else finish()

function finish(parts){
 progress('Fitting garments')
 if(parts)joinPattern(parts[0],true)
 else makePilot(true)
 polarReady=true
 const polar={v:n,i:m},evaDrape=drape
 if(parts)joinPattern(parts[1],false)
 else makePilot(false)
 fitPilot=null
const dial={v:n,i:m}
weight=0;secondary=0
// Kinetic navigation instrument
bone=55
ell([0,0,0],[2.03,2.03,2.03],black,4)
for(let i=0;i<9;i++)ring([0,(i-4)*.42,0],sqrt(4.2-((i-4)*.42)**2),sqrt(4.2-((i-4)*.42)**2),.074,i%2?optic:silver,i%2?7:4,0,48)
for(let i=0;i<3;i++){
 bone=56+i;let r=3.6+i*1.61
 ring([0,0,0],r,r,.098,i==1?lamp:optic,7)
 for(let j=0;j<48;j++){let a=j*TAU/48;ell([r*sin(a),0,r*cos(a)],[.095,j%6?.21:.54,.095],j%6?carbon:white,4,8,5)}
 ell([0,0,r],[.58,.58,.58],lamp,7,24,16)
}
// Pinned style for figure inspection. The side sections comb over the
// occiput, pass under a low band and roll around the axis of a knot.
const pinned={v:n,i:m,roots:fringe.length/((rootSteps+2)*4)}
bone=head
// A comb field on the cranium, with the pole at the gather rather
// than the crown. Each longitude follows a whole section of hair
// from the true hairline to the band. The pole is hidden in the knot.
const sweptCols=368,sweptRows=132,sweptStride=sweptCols+1
const bed=new Float32Array(6*sweptStride*(1+sweptRows))
const pull=t=>.62*(t-1.419+hypot(t-1.419,.109))+.153*smooth(1.18,.27,t)
const rake=sqrt(.84),drop=.4
const comb=Array.from({length:sweptStride},(_,j)=>{
 const a=TAU*(j/sweptCols-.5),v=spline(hairline,abs(a))[0]
 const [x,y,z]=scalp(a,v,0)
 const [X,Y,Z]=unit([x/7.33,(y-161.63)/11.91,(z+1.036)/10.5])
 const theta=Math.acos(-drop*Y-rake*Z)
 const p=atan2(X,rake*Y-drop*Z)
 return [theta,Math.tan(p*.5)*exp(-pull(theta))]
})
// Sweep out the actual head sections along each ray. This retains
// the frontal hairline and keeps both sides flush above the lobes.
function cranialRadius(x,y,z){
 let a=.55,b=1.47
 for(let i=0;i<13;i++){
   const r=.5*(a+b),v=580-62*(.63+y*r)
   const [w,,s,rear]=spline(skull,v)
   const q=abs(62*x*r/w),d=z*r-1.036-s
   if(v< -194||q>=1){b=r;continue}
   if(d>=0?d+s>faceZ(62*x*r,v):d<(rear-s)*sqrt(1-q*q))b=r
   else a=r
 }
 return (a+b)*.5
}
function gather(i,j){
 const u=i/sweptCols,v=j/sweptRows
 const az=(u-.5)*TAU
 const [from,k]=comb[i],theta=from*(1-v)
 const field=2*Math.atan(k*exp(pull(theta)))
 const combing=.059*sin(2*field+1.174)+.028*sin(9*az+3.16*v)
 const phi=field+sin(PI*v)*(.112+.072*cos(field)+combing)
 const axis=sin(theta)*cos(phi),x=7.33*sin(theta)*sin(phi)
 const y=11.91*(rake*axis-drop*cos(theta)),z=10.5*(-drop*axis-rake*cos(theta))
 const r=cranialRadius(x,y,z),h=y*r+161.63
 const occ=smooth(159.58,155.1,h)*smooth(-3.2,-7.,z)
 const crest=smooth(158.59,172.,h)
 const cluster=.24*sin(8*az+1.76*v)+.316*sin(13*az+6.74*v)+.23*sin(4*az-1.63*v)
 const wave=.125*sin(11*az+3.45*v+cluster)+.098*sin(23*az+3.24*v)+.061*sin(54*az+6.04*v)+.038*cos(73*az-5.87*v)
 const outOfSkin=smooth(.0,.129+.067*smooth(.94,2.42,abs(az)),v)
 const closeToHead=1.-.45*G(h-162.21,1.34)*G(z+.12,2.49)
 const pad=.143+.164*crest+.23*smooth(.87,.3,theta)+.182*sin(PI*v)
 const ridge=(wave+.078*cluster)*sin(theta)*(.254+.621*sin(PI*v))
 // The compressed inner layer follows the skull. Further out, hair
 // bridges the flatter portions of the head instead of copying them.
 const ez=z<0?11.602:9.98,ex=8.177
 const disc=(abs(x/ex)**2.103+abs(z/ez)**2.103)**(2.443/2.103)
 const outer=(disc+abs(y/13.34)**2.443)**(-1/2.443)
 const w=1/hypot(x,y,z)
 const rise=.961*smooth(159.88,170.75,h)
 const fall=smooth(-8.2,-10.3,z)*smooth(156.,161.4,h)
 const crown=(outer-r)/w*max(rise,.49*fall)
 const thickness=pad+.5*(crown-pad+hypot(crown-pad,.31))
 const softEdge=smooth(1.568,1.827,abs(az))*(1.-smooth(2.424,2.653,abs(az)))
 const offset=(thickness+ridge)*closeToHead*outOfSkin-(.019+softEdge*(.027+.012*cos(37*az)))*(1.-outOfSkin)
 const rad=r+w*(offset+occ*.087)
 const p=[x*rad,161.63+y*rad,-1.036+z*rad]
 const a=6*(i+sweptStride*j)
 bed.set([...p,x*w,y*w,z*w],a)
 return [...p,u,v]
}
grid(sweptCols,sweptRows,(u,t)=>gather(Math.round(sweptCols*u),Math.round(sweptRows*t)),hair,30,true,
  k=>Math.sign(V[k+4]*V[k]+V[k+5]*(V[k+1]-161.63)+V[k+6]*(V[k+2]+1.036)),'end')
function brushed(u,t,d){
 const f=clamp(t)*sweptRows,j=min(sweptRows-1,f|0)
 const x=(u-Math.floor(u))*sweptCols,i=x|0
 const k=6*(j*sweptStride+i),n=k+6*sweptStride
 const at=l=>mix(mix(bed[k+l],bed[k+6+l],x-i),mix(bed[n+l],bed[n+6+l],x-i),f-j)
 return [at(0)+d*at(3),at(1)+d*at(4),at(2)+d*at(5)]
}
for(let i=0;i<4128;i++){
 const u=(i+rand())/4128,phase=TAU*rand()
 const q=rand(),fly=q>.981,lift=.024+.217*q*q
 const len=fly?.246+.612*rand():.51+.469*rand()
 const width=.0034+.0062*rand(),wave=.00082+rand()**2*.00613
 const start=.012*rand(),height=fly?.529:lift
 const f=t=>brushed(u+wave*sin(5.64*t+phase)*sin(PI*t)+.0093*t*cos(phase),start+len*t,
   .026+height*sin(PI*t)+.019*sin(13*t+phase)+.029*t)
 const rim=smooth(.426,.528,abs(2*u-1))*(1.-smooth(.769,.932,abs(2*u-1)))
 rootFibre(f,t=>width*(.461+.539*smooth(0,.15,t))*(1-t**3.37)*(1.-rim*(1.-smooth(.0,.111+.058*q,t))),mul(hair,.89+1.06*rand()))
}
// Lay narrow comb strokes along the low knot. The path is common to
// a handful of neighbouring hairs. Each separates near the band.
const braidSeed=seed
for(let i=0;i<208;i++){
 const u=(i+rand())/208,phase=TAU*rand(),sway=rand()-.5
 const height=.036+.291*rand()**1.4
 const start=.056+.29*rand()**1.9,reach=.94-.16*rand()
 const width=.0012+.0041*rand(),amp=.017*(rand()-.5)
 for(let k=0;k<7+(i%11);k++){
   const root=u+width*(rand()-.5),r=rand(),turn=rand(),p=rand()*TAU
   const path=t=>{
     const travel=mix(start-.091*r,reach-.033*turn,t)
     const rel=sin(PI*t)
     const split=.0014*sin(8.068*t+p)+.018*sway*t*t
     const lane=root+rel*(amp*sin(5.13*t+phase)+split)
     const lift=.061+rel*(height+.032*sin(5.8*t+phase)+.078*(turn-.5))-.128*t**4
     return brushed(lane,travel,lift)
   }
   rootFibre(path,t=>(.0026+.0038*r)*sin(t*PI)**.284,mul(hair,.813+1.281*turn+.38*sin(phase)))
 }
}
seed=braidSeed
// Staggered roots at the recessed hairline hide the edge of the
// undergrowth, especially at the back of the ear and on the neck.
for(let i=0;i<2932;i++){
 const u=rand(),a=abs(2*u-1)
 const offset=.003+.027*rand(),h=.054+.16*rand(),v=.096+.239*rand()
 const wave=.011*rand()-.0055,phase=TAU*rand(),length=rand()
 const p=t=>{
   const pt=brushed(u+wave*t,offset+v*t,.019+h*sin(PI*t)*(.51+length))
   const k=exp(-t*9)*smooth(.43,.67,a)
   pt[1]-=k*(.01+.376*length+.14*sin(phase))
   pt[2]+=.178*k*sin(phase)
   return pt
 }
 rootFibre(p,t=>(.0029+.0036*length)*smooth(0,.218+.213*smooth(.442,.591,a),t)*(1-t**3.39),mul(hair,1+rand()*.96))
}
// Narrow sections combed across the temporal hairline tuck behind the
// upper ear. Fine growth around the mastoid blends into the nape.
for(let s of [-1,1]){
 for(let i=0;i<443;i++){
   const q=rand(),f=rand(),w=rand(),tail=rand(),lo=rand()
   const a=.608+.516*q,h=spline(hairline,a)[0]
   const height=.049+.443*f
   const k=1.206-1.334*q+.206*lo+.217*sin(17*q)+.32*(w-.54)
   // Follow the common curve at the temple before fanning around
   // the helix. Control vertices are not points on the strand.
   const pts=[
     scalp(s*a,h-113-21*w,.118),
     scalp(s*(a+.059),h-56-19*lo,.293),
     [s*(6.617+.226*q+.34*f),164.228+1.971*k+.628*w,3.731-.353*q-.319*tail],
     [s*(6.93+.57*height),162.417+1.329*k+.533*f,2.881-.347*q-.119*tail],
     [s*(7.032+.748*height),161.587+1.034*k+.567*f,1.622+.343*w-.256*q],
     [s*(7.178+height),162.096+.913*k+.478*f,.484+.231*w-.367*q],
     [s*(7.279+height),162.238+.816*k+.38*f,-.644-.46*w],
     [s*(7.082+height),161.539+k+.16*lo,-2.047],
     [s*(6.48+height+.472*tail),159.34+.791*w,-3.687],
     [s*(5.86+.67*tail),157.9+.548*lo,-6.194]]
   const path=t=>{
     const x=t*(pts.length-1),i=Math.floor(x),v=x-i,u=1-v
     const point=j=>pts[max(0,min(pts.length-1,i+j))]
     const a=point(-1),b=point(0),c=point(1),d=point(2)
     const s0=u*u*u,s3=v*v*v,s1=4-6*v*v+3*s3,s2=4-6*u*u+3*s0
     return b.map((value,j)=>(s0*a[j]+s1*value+s2*c[j]+s3*d[j])/6)
   }
   rootFibre(path,t=>(.0023+.0044*w)*(.32+.68*sin(PI*t))*(1.-t**4),mul(hair,.793+f*1.42))
 }
 for(let i=0;i<318;i++){
   const a=1.555+.655*rand(),b=rand(),q=rand(),phase=rand()*TAU
   // Start below the brushed edge on the mastoid, growing back
   // toward the knot. Hair that begins below the comb line turns
   // upward slightly before joining the gathered section.
   const v=spline(hairline,a)[0]-12+51*b**2+.43*s
   const reach=.186+.213*q+.072*b
   const turn=44+57*q+14*sin(phase)
   const lift=.038+.291*q
   const path=t=>{
      const u=.893*t+.107*t*t
      const theta=a+reach*u+.0073*sin(phase+5.39*t)
      const row=v+turn*t+(.13-.69*b)*37*t*t+19*sin(PI*t)*cos(phase+2.41*t)
      return scalp(s*theta,row,-.011+lift*sin(PI*t)+.031*t)
   }
   rootFibre(path,t=>(.00217+.00289*q)*smooth(.02,.265,t)*(1.-.976*t**2.742),mul(hair,.98+1.863*rand()))
 }
 // Small groups emerge from staggered follicles on the mastoid.
 // A C-shaped lift gives the shorter hairs a second direction before
 // the low section joins the knot. No blunt ends at the parting line.
 const straySeed=seed
 for(let j=0;j<158;j++){
    const u=(j+rand())/158,phase=TAU*rand(),k=rand()
    const a=1.731+.524*u+.017*sin(9.47*u+.627*s)
    const start=spline(hairline,a)[0]+49.*rand()**1.61-14
    const span=.115+.247*rand(),turn=1.67*sin(phase)+.41
    const skew=.102*sin(11.3*u+.462*s)
    const tip=52+73*k+12*sin(17.97*u)
    const height=.032+.143*rand()**2
    const length=.62+.379*rand()
    for(let n=0;n<2+j%5;n++){
       const g=rand()-.5,f=rand(),x=a+g*.031
       const y=start+11*f
       const w=.00118+.00188*rand()
       rootFibre(t=>{
          const v=t*(length+.118*f)
          const bend=sin(PI*v)
          const z=x+span*v+(.004*turn-.02*skew)*bend+.003*g*sin(8.63*v+phase)
          const row=y+v*tip+21.3*turn*bend*.49+14.*g*sin(6.34*v)+15.36*skew*v
          const lift=-.015+.063*v+(height+.018*g)*bend+.012*sin(6.*v+phase)
          return scalp(s*z,row,lift)
       },t=>w*smooth(.03,.43,t)*(1.-.982*t**2.67),mul(hair,1.12+1.81*rand()+.747*k))
    }
 }
 seed=straySeed
}
// Soft broken edge above the nape. Hairs emerging below the comb line
// arc back and re-enter the brushed mass on the way into the clasp.
const napeSeed=seed
for(let i=0;i<448;i++){
 const a=(rand()-.5)*.305,f=rand(),u=rand(),v=rand(),phase=rand()*TAU
 const path=t=>{
   const p=brushed(a+t*(.027*sin(phase)-.179*a),.004+t*(.082+.287*f),.031+.079*sin(t*PI))
   const b=(1.-smooth(.024,.83,t))*(.077+.384*v**1.7+.041*sin(5.78*t+phase))
   return [p[0]+b*sin(phase),p[1]-b,p[2]+.415*b-.029*u]
 }
 rootFibre(path,t=>(.0016+.0025*f)*smooth(.0,.216,t)*(1.-t**3),mul(hair,1.16+u*1.38))
}
seed=napeSeed
// Coiled ends. A roll of hair turns through the centre and tucks
// beneath the next section, with a slight upward bias at the band.
const knot=(u,t,d=0)=>{
 const b=TAU*t,a=TAU*u
 const angle=a+.21*cos(b-.61)+.43*sin(b+.235)+.036*sin(3*b+a)
 const bend=.321*sin(2*a+b+.41)+.241*cos(a*3+2*b)
 const sweep=.098*sin(7*a+2*b)+.039*sin(18*a+5*b)
 const r=1.954+(.93*cos(a-1.06)+.189)*.317+(1.71+sweep+.201*bend+d)*cos(b)
 const depth=(3.008+bend+.91*sweep+d)*sin(b)+.254*cos(a-.6)+.323*sin(a*3+b)
 const y=.933*r*cos(angle)
 return [.892*r*sin(angle)-.097,157.43+.911*y-.095*depth,-11.67-.896*depth-.119*y,t,u]
}
ell([0,157.58,-10.57],[2.788,2.723,2.051],hair,3,52,38)
// Wrap a final narrow length over the elastic. The strand direction
// turns around the base of the knot and tucks into the lower roll.
function binding(u,t,d=0){
 const a=TAU*u,b=TAU*t
 const r=2.571+(.628+d)*cos(b)+.085*sin(6*a+b)+.116*cos(a-1.7)
 const curl=r*cos(a)
 return [1.024*r*sin(a),157.541+.987*curl,-10.74-(.971+d)*sin(b)-.139*curl+.276*sin(a-.73),t,u]
}
grid(141,44,(u,v)=>binding(u,v),hair,24,true)
const bandSeed=seed
for(let i=0;i<639;i++){
 const start=rand(),lane=rand(),spin=.193*(rand()-.5),dy=.024+.095*rand(),phase=TAU*rand()
 rootFibre(t=>binding(start+.47*t,lane+spin*t+.023*sin(5*t+phase),dy*sin(PI*t)+.039).slice(0,3),
   t=>(.0021+dy*.038)*(.4+.6*sin(PI*t)),mul(hair,.93+.727*rand()))
}
seed=bandSeed
grid(188,96,(u,v)=>knot(u,v),hair,24,true)
for(let i=0;i<870;i++){
 const u=rand(),t=rand(),phase=TAU*rand(),lift=.038+.214*rand()
 const length=.317+.294*rand(),spin=.074+rand()*.129
 rootFibre(j=>knot(t+length*j,u+spin*j+.009*sin(j*6.28+phase),.036+lift*sin(j*PI)).slice(0,3),
   j=>(.0038+.0067*lift)*(.26+sin(PI*j)*.74),mul(hair,.98+rand()*.94))
}
// A low chignon wraps over its own tucked ends. Each section carries
// a continuous frame along its spine. A second, thinner roll overlaps
// the first, with fine filaments bridging between turns.
function chignon(points,phase,turn,hairs){
 const controls=points.map(([x,y,d,w,h],i)=>[i,x,157.58+y,-11.38-d-.212*y,w,h])
 const at=v=>spline(controls,clamp(v)*(points.length-1))
 const path=[]
 let side
 for(let i=0;i<=86;i++){
   const v=i/86,[x,y,z,w,h]=at(v)
   const t=unit(sub(at(v+.003).slice(0,3),at(v-.003).slice(0,3)))
   const n=unit(cross(t,side||unit(cross([0,0,-1],t))))
   side=unit(cross(n,t))
   path.push([i,x,y,z,w,h,...side,...n])
 }
 const roll=(u,v,off=0)=>{
   const [x,y,z,w,h,ax,ay,az,bx,by,bz]=spline(path,86*v)
   const twist=turn*(v-.469)+.139*sin(v*6.4+phase)
   const a=TAU*u+twist
   const ridge=.061*sin(9*a-3*twist+phase)+.039*sin(22*a-9*twist+phase)+.017*sin(43*a+phase*2.27)
   const tip=smooth(0.,.061,v)*smooth(1.,.928,v)
   const p=cos(a)*(w+off+ridge)*tip,q=sin(a)*(h+off+ridge)*tip
   return [x+ax*p+bx*q,y+ay*p+by*q,z+az*p+bz*q,u,v]
 }
 grid(100,86,(u,v)=>roll(u,v),hair,24,true,1,[0,0,-1])
 for(let i=0;i<hairs;i++){
   const u=(i+rand())/hairs,f=rand(),s=rand()-.5,wave=rand()*TAU,height=.038+.184*rand()**2+.23*(rand()>.963)
   const start=.13*f,length=.974-start-.221*rand()
   const distance=.047*s+.016*rand()
   rootFibre(v=>{
     const value=sin(PI*v)
     const q=u+distance*v+.0121*sin(v*6.11+wave)*value
     return roll(q,start+v*length,.016+height*value-.063*(1-value)**3).slice(0,3)
   },v=>(.0031+.0046*f)*(.116+.884*sin(v*PI)**.36),mul(hair,.817+.713*f+.421*rand()))
 }
}
chignon([[-.51,-2.01,-.81,.48,.49],[1.07,-2.03,.81,1.12,.77],
 [2.31,-1.62,1.57,1.36,1.14],[2.59,.08,2.05,1.26,1.15],
 [1.86,1.47,1.981,1.55,1.231],[.284,1.593,2.008,1.47,1.174],
 [-1.193,1.16,2.284,1.26,1.237],[-1.43,.246,1.872,1.17,.876],
 [-.4,-.31,.37,.57,.51]],.1,2.91,1372)
chignon([[.41,1.48,-.766,.48,.52],[-1.48,2.16,.283,1.13,.916],
 [-2.684,1.2,1.336,1.215,1.17],[-2.741,-.192,2.041,1.323,1.076],
 [-1.634,-1.02,2.592,1.31,1.237],[.056,-1.02,2.768,1.348,1.033],
 [1.52,-.64,2.727,1.342,1.239],[2.61,-.38,1.857,.943,.822],
 [2.21,.446,.231,.61,.633],[1.1,1.47,-.52,.28,.34]],3.73,-3.249,1481)
checked()
let verts=V.subarray(0,n*16),idx=I.subarray(0,m)
const links=adjacent.subarray(0,n*4)
const roots=new Float32Array(fringe)
const sleeves=new Float32Array(guideData)
const stitches=stitchData.map(t=>new Uint32Array(t))
postMessage({lidData,borderData,profileRows,stations,cranialField,forehead,bristles,stitches,sleeves,verts,idx,common,polar,dial,drape,evaDrape,links,pinned,roots,rootSteps},[...profileRows.map(r=>r[1].buffer),cranialField.buffer,forehead.buffer,...stitches.map(t=>t.buffer),sleeves.buffer,roots.buffer,verts.buffer,idx.buffer,drape.buffer,evaDrape.buffer,links.buffer])
}
}
