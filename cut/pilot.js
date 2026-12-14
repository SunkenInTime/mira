// ORBITAL 09 · Shared figure and Pilot suit. All cuts are evaluated on the same
// continuous anatomical surface. World coordinates are centimetres.
function makePilot(pressurized=false){
 // Centimetre offsets from the figure study. Apply the corrections to
 // all trim and base vertices before evaluating their tangent planes.
 // Natural cubic sections share both slope and curvature at each
 // station. Specular highlights should move across stations without
 // acquiring a horizontal crease. Factor the system once per pattern.
 function contour(nodes){
   const n=nodes.length,span=nodes.slice(1).map(([y],i)=>y-nodes[i][0])
   const d=nodes.map(k=>k.slice(1).fill(0)),off=new Float64Array(n)
   for(let i=1;i<n-1;i++){
     const lo=span[i-1],hi=span[i],scale=1/(2*(lo+hi)-lo*off[i-1])
     off[i]=hi*scale
     for(let j=0;j<d[i].length;j++){
       const a=nodes[i-1][j+1],b=nodes[i][j+1],c=nodes[i+1][j+1]
       d[i][j]=(6*((c-b)/hi-(b-a)/lo)-lo*d[i-1][j])*scale
     }
   }
   for(let i=n-2;i>0;i--)for(let j=0;j<d[i].length;j++)d[i][j]-=off[i]*d[i+1][j]
   return y=>{
     let i=0
     while(i<n-2&&y>nodes[i+1][0])i++
     const h=span[i],v=clamp((y-nodes[i][0])/h),u=1-v
     const a=h*h*(u*u*u-u)/6,b=h*h*(v*v*v-v)/6
     return d[i].map((r,j)=>u*nodes[i][j+1]+v*nodes[i+1][j+1]+a*r+b*d[i+1][j])
   }
 }
 // Round a half-wave through the side plane, keeping the slope of the
 // anterior curve and zero curvature at its junction with the back.
 function anterior(z,r){
   if(z>=r)return z
   if(z<=-r)return 0
   let t=(z/r+1)*.5
   return r*t*t*t*(2-t)
 }
 const landmarks=[[0,0],[11,0],[24,1.54],[35,3.878],[47,5.77],[61,6.57],[74,7.1],
   [82,7.66],[88,8.296],[96,9.166],[101,9.140],[106,8.415],[110,7.967],
   [117,7.236],[129,5.090],[136,5.192],[140,4.418],[144,2.86],[147,2.07],[149,1.8]]
 const fitHeight=y=>y+spline(landmarks,y)[0]
 // A continuous grade from the trapezius to the acromion. The cap,
 // its facing and the upper yoke meet on the same shoulder line.
 const shoulderDrop=(x,y)=>pressurized?0:(-0.297*smooth(4.76,7.23,abs(x))+1.133*smooth(7.68,15.071,abs(x)))*smooth(134.65,144.27,y)
 // Drop the boot cuff and the woven insert together. Keep the
 // sole, heel and ankle centre fixed along the entire shin.
 const ankleFit=y=>y-0.9370*smooth(9.48,15.17,y)*smooth(26.,15.17,y)
 fitPilot=(p,joint)=>{
   if(joint>=3&&joint<50){
     // Hands are positioned by the raised wrist solver.
     if([3,4,21,25,26,43].includes(joint)){
       // Carry the sleeve length into the forearm, leaving a rigid
       // section either side of the elbow and at the glove opening.
       const y=p[1]+4.12
       p[1]=y-0.36*smooth(131.,112.41,y)-1.66*smooth(109.41,90.66,y)
     }
     return
   }
   // Follow the inward slope of the femur to the patella. The ankle
   // and high hip retain their widths, including through a deep knee bend.
   if(joint>=50)p[0]-=Math.sign(p[0])*1.29*smooth(15,47,p[1])*smooth(79,47,p[1])
   // The shoe is drafted at finished length. The toe, heel and insole
   // use the same rest coordinates as the ankle solver.
   p[1]=fitHeight(p[1])
   if(!pressurized&&joint>=50&&p[1]<26){
     // Let the shin tapes run underneath the collar of the boot.
     p[1]=ankleFit(p[1])
   }
   // The elastic yoke carries the front higher over the ribs than
   // the side panel. Keep its full depth whilst redistributing the
   // slope over the clavicle and the shorter return under the bust.
   if(joint<2&&p[1]>114.6&&p[1]<144.1){
     const v=(p[1]-129.35)/14.75
     const bias=(1-v*v)**4*smooth(2.4,11.2,p[2])
     p[1]+=(pressurized?.454:.877)*bias
   }
   // Let the neckline fall below the tendons and rise gently toward
   // the back. The zipper, lining and woven yoke follow the same cut.
   if(!pressurized&&p[1]>134.41&&joint<2){
     const x=abs(p[0]),y=p[1],z=p[2]
     const edge=smooth(134.41,148.14,y)*(1-smooth(3.6,12.09,x))
     // Shape the collar as a single tilted oval, grading out the
     // flare at the shoulders. Ease the placket in below the chin.
     const pitch=smooth(-6.64,4.53,z)
     const flare=1.-smooth(3.74,10.98,x)
     p[1]-=edge*(.889+1.967*pitch)
     p[0]*=1+(.188+.033*pitch)*edge*flare
     p[2]+=edge*(.606*pitch-.081)
     p[1]-=shoulderDrop(x,y)
   }
   if(!pressurized&&joint<2&&p[1]>115.){
     // The presternal sheet bridges both sides of the collar. Let it
     // roll down the rib cage before it takes the supported front.
     const y=p[1],f=smooth(.61,6.44,p[2])
     const ease=(.674*G(y-130.39,5.857)-.622*G(y-126.21,4.31))*smooth(4.,12.81,p[2])
     const sheet=1.298*G(y-140.74,4.128)+.481*G(y-143.163,2.91)
     p[2]-=sheet*f*smooth(128.,132.64,y)+ease*smooth(115.,122.,y)
     // Taper the back into the nape along the upper trapezius.
     const returnToNape=smooth(-4.387,-8.32,p[2])*smooth(128.,137.42,y)
     p[2]+=1.046*G(y-140.88,5.727)*returnToNape
   }
   if(!pressurized&&p[1]>87.1&&p[1]<112.4&&(joint<2||joint>=50)){
     // Follow the sacrum beneath the raised rear of the belt. Leave
     // the lower seat and the attachment to the hamstring untouched.
     const y=p[1],fold=smooth(89.,101.61,y)*smooth(112.4,104.,y)
     p[2]+=.734*fold*smooth(4.13,10.69,-p[2])
   }
 }
 const knit=16,glaze=17,ceramic=18,metal=19,mould=20,mesh=21
 const bodyColor=[.063,.129,.154],soft=[.086,.111,.134],petrol=[.033,.238,.246],
       oxide=[.77,.292,.093],champagne=[.781,.556,.354],pewter=[.484,.536,.57],
       pearl=[.859,.854,.816],coal=[.126,.149,.165],edge=[.031,.042,.053],
       enamel=[.89,.296,.057],screen=[.108,.883,.978],leather=[.073,.076,.086]
 const anchor=(id,other=0,w=0)=>{bone=id;secondary=other;weight=w}
 const eva=pressurized&&makePressure({surface,seam,strip,boundPanel,anchor,fitHeight,fasten,zipper,instrument})

 // The two gauntlets share an instrument housing. Its gasket and
 // brushed rim follow the taper of the forearm. Surface coordinates
 // face the observer on *both* arms, even with the left chart mirrored.
 function instrument(s,mount,wide){
   const rim=wide?.047:.043,base=wide?.052:.039
   // A shallow cylindrical lens stands on a compliant mount. The
   // circular markings must not stretch when the sleeve gets wider.
   const point=(u,t,d=0)=>mount(u,t,d).slice(0,3)
   const centre=point(.5,.5,.096)
   const top=unit(sub(point(.5,1),point(.5,0)))
   const rail=sub(point(.929,.5),point(.071,.5))
   const normal=mul(unit(cross(rail,top)),s)
   const across=mul(cross(top,normal),s)
   const width=wide?6.94:3.821,height=wide?8.771:8.226
   const R=wide?7.22:6.92
   const arc=(u,t)=>{
     const x=2*u-1,y=2*t-1
     return [u-.062*x*y**6,t-base*y*x**6]
   }
   const corner=(x,y,d=0)=>{
     const [u,t]=arc(x,y)
     const a=(u-.5)*width/R,r=R+d
     return add(centre,add(mul(normal,r*cos(a)-R),add(mul(top,(t-.5)*height),mul(across,r*sin(a)))))
   }
   // Rolled rim over a dark elastomer foot. Extend its side wall
   // through the sleeve so the mounting is closed in grazing light.
   for(let j=0;j<4;j++){
     const sideUV=u=>[[u,0],[1,u],[1-u,1],[0,1-u]][j]
     grid(j%2?64:44,10,(u,t)=>{
       const [x,y]=sideUV(u),[v,w]=arc(x,y)
       const inner=point(v,w,-.27)
       const outer=corner(x,y,.113)
       return add(mul(inner,1-t),mul(outer,t))
     },edge,mould,false,s)
   }
   const bevel=(u,t)=>{
     const q=sin(PI*u)*sin(PI*t)
     return corner(u,t,.113+.056*smooth(0.,.056,q))
   }
   grid(44,64,bevel,soft,mould,false,s)
   for(let a of [0,1]){
     const du=a===0?.048:.952,dt=a===0?.027:.973
     seam(t=>corner(du,.03+.94*t,.183),rim,pewter,metal,58,8)
     seam(u=>corner(.053+.894*u,dt,.18),rim,pewter,metal,38,8)
   }
   const glass=(u,t,d=0)=>corner(.089+.822*u,.099+.802*t,.203+d)
   for(let a of [0,1]){
     seam(t=>glass(a,t,.013),.043,edge,mould,52)
     seam(u=>glass(u,a,.013),.043,edge,mould,33)
   }
   grid(39,48,(u,t)=>{
     const p=glass(u,t,.011*sin(u*PI)*sin(t*PI))
     return [p[0],p[1],p[2],s>0?u:1-u,1-t,wide?1.18:2.047]
   },[.019,.109,.153],27,false,s)
   // Captive fasteners and a recessed rectangular optical port.
   for(let t of [.061,.94]){
     for(let u of [.149,.851]){
       const r=wide?.023:.033
       const dot=(a,d)=>corner(u+r*cos(TAU*a),t+.0152*sin(TAU*a),d)
       seam(a=>dot(a,.196),.037,champagne,metal,19)
       seam(a=>corner(u+r*(a-.5),t+.01*(a-.5),.2),.031,leather,mould,7)
     }
     seam(a=>corner(.343+a*.314,t,.178),.097,edge,mould,23,8)
     if(t<.1){
       for(let j=0;j<3;j++)seam(a=>corner(.385+.087*j+.053*a,t,.244),.036,j===0?screen:pewter,j===0?7:metal,5)
     }else seam(a=>corner(.393+a*.214,t,.248),.038,champagne,metal,16)
   }
 }
 // Rounded rectangles share perimeter samples across every bevel.
 // A pierced plate continues down the reveal, across the reverse
 // and back to the outside. The aperture is open from both sides.
 function hardwarePlate(frame,outer,back,front,b,color,mat=metal,hole=null,steps=32){
   const rings=[]
   const row=(shape,offset,z)=>rings.push([shape,offset,z])
   const roll=(shape,inside)=>{
     const sign=inside?-1:1
     const [a,z]=inside?[front,back]:[back,front]
     const k=sign*b
     row(shape,-1.34*k,a)
     row(shape,-k,a)
     row(shape,-.5*k,a+.134*k)
     row(shape,-.134*k,a+.5*k)
     row(shape,0,a+k)
     row(shape,0,z-k)
     row(shape,-.134*k,z-.5*k)
     row(shape,-.5*k,z-.134*k)
     row(shape,-k,z)
     row(shape,-1.34*k,z)
   }
   if(!hole)row(null,0,back)
   roll(outer,false)
   if(hole){roll(hole,true);rings.push(rings[0])}
   else row(null,0,front)
   const [cx,cy]=outer
   const axis=unit(sub(frame(cx,cy,front),frame(cx,cy,back)))
   const count=rings.length-1
   const start=n
   grid(steps,count,(u,t)=>{
     const [shape,g,z]=rings[Math.round(t*count)]
     if(!shape)return frame(cx,cy,z)
     const [x,y,w,h,r]=shape
     const f=u*4,j=Math.floor(f)%4,v=(f%1)*2
     const a=(j+min(1,v))*.5*PI
     const dx=j===0||j===3?1:-1,dy=j<2?1:-1
     const off=1-2*max(0,v-1)
     return frame(x+dx*(w-r)*(j%2?1:off)+(r+g)*cos(a),
                  y+dy*(h-r)*(j%2?off:1)+(r+g)*sin(a),z)
   },color,mat,true,1,hole?null:axis)
   // Satin-finished hardware is separate from the metallic piping.
   if(mat===metal)for(let i=start;i<n;i++)V[16*i+15]=-1.875
 }
 // Sample the zipper by length over the finished, curved centre front.
 // Its teeth alternate sides, with a narrow neck under a rounded head.
 // The seam pass registers the pitch and frame of each metal part.
 function zipper(lo,hi,stand,pitch,paint){
   const path=[]
   let length=0
   for(let k=0;k<=800;k++){
     const h=mix(lo,hi,k/800)
     const point=surface(1,0,h,stand)
     fitPilot(point,0)
     const [,y,z]=point
     if(k)length+=hypot(y-path[k-1].y,z-path[k-1].z)
     path.push({y,z,length})
   }
   const count=Math.round(length/pitch)
   const step=length/count
   const table=stitchData[+pressurized]
   let i=1
   // Keep the pressure suit gauge. Pilot uses a flatter, broader tooth
   // with a close-running head and a narrower throat.
   const rim=pressurized?[
    [-.084,0,0,.021],[-.081,.043,.047,.022],
    [-.054,.061,.073,.021],[-.022,.067,.085,.019],
    [.028,.063,.081,.014],[.061,.048,.069,.008],
    [.108,.053,.081,.005],[.173,.095,.101,.006],
    [.238,.114,.11,.009],[.304,.117,.101,.008],
    [.347,.103,.075,.006],[.371,.071,.049,.004],
    [.377,0,0,0]]:[
    [-.108,0,0,.017],[-.106,.059,.057,.018],[-.096,.086,.075,.018],
    [-.071,.097,.085,.019],[-.043,.094,.086,.019],[-.012,.085,.08,.017],
    [.018,.074,.067,.012],[.049,.064,.06,.01],[.079,.061,.064,.009],
    [.106,.073,.078,.007],[.136,.112,.092,.006],[.159,.134,.099,.008],
    [.208,.139,.102,.009],[.323,.139,.101,.007],[.369,.128,.083,.005],
    [.392,.088,.053,.002],[.397,0,0,0]]
   anchor(47)
   for(let j=0;j<=count;j++){
     const side=j%2?1:-1
     while(i+1<path.length&&path[i].length<step*j)i++
     const a=path[i-1],b=path[i],u=(step*j-a.length)/(b.length-a.length)
     const y=mix(a.y,b.y,u),z=mix(a.z,b.z,u)
     const begin=n,size=step/.174
     grid(pressurized?10:12,rim.length-1,(v,t)=>{
       const [x,ry,rz,cap]=rim[Math.round(t*(rim.length-1))]
       const dy=ry*sgnpow(sin(TAU*v),pressurized?.62:.45)
       const dz=rz*sgnpow(cos(TAU*v),pressurized?.56:.43)
       return [side*x*(pressurized?1.068:1),y+size*dy,z+dz+cap]
     },paint(j),metal,true,-side,[side,0,0])
     // Low byte zero selects a tooth rather than a piping section.
     const pack=((n-begin)<<8)+(j===0?65536:0)+(j===count?131072:0)+(Math.round(step*32768)<<18)
     table.push(begin,pack,Math.round(y*65536),Math.round(z*65536))
   }
 }
 // Fasteners are rigid parts. Register each mounting point and the
 // slope of its backing so the shader can fit a moving tangent frame.
 function fasten(slot,rear,h){
   const sign=rear?-1:1
   const probe=y=>surface(1,rear?1:0,y)
   const [x,y,z]=probe(h)
   const slope=(probe(h+1.7)[2]-probe(h-1.7)[2])/(fitHeight(h+1.7)-fitHeight(h-1.7))
   const i=4*(1+slot+(pressurized?0:3))
   guideData[i]=x
   guideData[i+1]=fitHeight(y)
   guideData[i+2]=z
   guideData[i+3]=slope
   anchor(44+slot)
   return (x,dy,d)=>[x,fitHeight(h)+dy,z+sign*d]
 }
 // Posterior profile at the hamstring, gluteal fold, fullest projection
 // and lumbar hollow. The two sides are carried by separate thigh joints.
 // Heights in the unposed pattern. The seat projects from the hamstring
 // on an arc that tapers laterally and lifts toward the sacrum.
 const sacral=contour([[58,5.86],[65,7.946],[70,8.644],[73.72,8.973],
 [76.18,9.511],[78.37,10.238],[79.926,11.642],[82.18,12.713],[84.68,13.639],
 [87.62,13.89],[89.84,13.79],[93.72,12.677],[97.31,11.169],
 [101.31,9.48],[105,8.72],[109,8.608],[114,8.98]])
 // Half breadth, depth, femur offset and sagittal centre. The
 // anterior tibia is straight while the muscle turns above mid-calf.
 // Widen the condyles independently of the low quadriceps.
 const leg=contour([
 [7,3.06,3.58,12.54,-1.13],
 [12,2.639,3.451,12.48,-1.309],
 [15.8,2.412,3.15,12.3508,-1.12],
 [19.65,2.812,3.327,12.387,-1.192],
 [24,3.572,4.014,12.391,-1.403],
 [28,4.354,4.558,12.348,-1.551],
 [32.36,4.803,4.924,12.176,-1.323],
 [35.88,4.748,4.969,11.973,-0.866],
 [39.36,4.588,5.173,11.58,-0.081],
 [42.63,4.723,5.5,11.091,0.545],
 [44.41,4.835,5.819,10.893,0.614],
 [46.87,5.035,6.164,10.794,0.435],
 [50.8,5.424,6.926,10.689,0.678],
 [54.2,5.748,7.455,10.553,0.689],
 [59.5,6.285,8.21,10.424,0.779],
 [64,6.839,8.711,10.236,0.182],
 [69.2,7.506,8.94,9.874,-0.436],
 [74,8.117,9.287,9.614,-0.803],
 [78.4,8.492,9.632,9.395,-0.522],
 [82,8.834,9.447,8.834,-0.69],
 [85.5,9.073,9.857,9.073,-0.67],
 [90,9.082,10.177,9.082,-0.63],
 [96,8.27,10.15,8.27,-0.57]])
 // Cross sections of the Pilot suit in finished centimetres. Along
 // each row the uniform cubic has a support station on both ends.
 // The rows tighten at the fold so that the cloth can roll under in
 // a short arc medially and a longer sweep on the outside of the leg.
 const seatStations=contour([
 //  y    x -1.5    0      1.5      3      4.5      6      7.5      9      10.5    12     13.5    15     16.5    18     19.5
   [74   ,  3.5574,  0.5367, -2.5966,  7.9529,  3.9661,  8.6301,  8.1786,  8.9508,  8.9003,  8.5303,  7.6671,  6.9218,  3.9824,  0.5209, -2.4886],
   [77.5 ,  6.1983,  2.3811, -2.1011,  4.4337,  7.0971,  7.9015,  8.7427,  9.0995,  9.1824,  8.9442,  8.2360,  7.0451,  5.0779,  2.1841, -4.3271],
   [80.5 ,  3.8000, -0.1090, -3.4320,  5.1922,  7.5133,  8.6011,  9.0517,  9.4407,  9.6155,  9.4398,  8.6980,  7.7100,  5.4049,  3.1891, -0.2614],
   [82.5 , -8.3026, -5.5692, -0.8240,  5.7437,  7.9846,  9.0933,  9.4805,  9.7725,  9.8784,  9.6956,  8.9528,  7.9580,  5.6759,  3.3812,  0.4494],
   [84   ,-20.4104,-11.0477,  1.6513,  6.3448,  8.3174,  9.2717,  9.6646,  9.9876, 10.1226,  9.9318,  9.1563,  8.1623,  5.9608,  3.3041,  0.0388],
   [85.5 ,-17.0783, -7.3035,  3.0616,  6.6831,  8.3596,  9.1129,  9.5701, 10.0514, 10.3582, 10.2150,  9.4311,  8.4158,  6.6376,  3.5583, -2.2424],
   [86.7 ,-13.0593, -5.0807,  4.6539,  7.0282,  8.4793,  9.0969,  9.6248, 10.1969, 10.5966, 10.4970,  9.7186,  8.5236,  6.7236,  3.5268, -2.4038],
   [87.75,-11.6040, -0.8092,  5.9099,  7.7389,  9.0607,  9.7888, 10.3970, 10.8478, 11.1022, 10.9205, 10.0504,  8.7756,  7.1000,  3.6520, -3.1666],
   [88.6 ,-14.0176,  1.5669,  7.0128,  8.5993, 10.0248, 10.9278, 11.4038, 11.6473, 11.7461, 11.4379, 10.4057,  9.1659,  7.6637,  3.9287, -4.3840],
   [89.4 ,-15.1573,  2.8906,  8.0774,  9.6042, 11.1992, 11.9900, 12.2784, 12.3378, 12.3585, 11.9841, 10.7969,  9.6335,  8.3518,  4.2243, -5.7781],
   [90.2 , -9.3459,  4.7432,  9.0961, 10.8181, 12.3269, 12.8339, 12.8804, 12.8562, 12.8826, 12.5122, 11.2224, 10.0966,  9.0186,  4.3767, -6.8481],
   [91.1 , -0.8612,  7.0976, 10.4444, 12.1954, 13.2209, 13.4404, 13.3932, 13.3741, 13.3354, 12.9661, 11.6812, 10.5689,  9.8536,  4.5213, -8.9349],
   [92.25, 17.9974,  9.9271, 11.9289, 13.2974, 13.8413, 13.9179, 13.8688, 13.8441, 13.7240, 13.3066, 12.0605, 10.8940, 10.1510,  4.2578, -9.1330],
   [93.75, 25.0316, 11.5963, 12.6581, 13.7472, 14.1266, 14.2777, 14.2922, 14.2481, 14.0248, 13.5195, 12.3021, 11.0344, 10.1052,  4.1491, -7.9109],
   [95.5 , 25.2214, 12.1805, 12.8903, 13.8264, 14.2211, 14.4652, 14.5327, 14.4862, 14.2098, 13.6377, 12.4021, 11.0609, 10.1543,  4.2503, -8.3170],
   [97.5 , 23.8867, 12.3335, 12.9061, 13.7601, 14.1643, 14.4261, 14.5089, 14.4496, 14.1485, 13.5251, 12.2718, 10.7037,  9.0569,  3.9110, -5.7480],
   [99.7 , 20.3587, 12.1156, 12.6691, 13.4078, 13.7855, 14.0073, 14.0550, 13.9803, 13.6375, 12.9159, 11.5512,  9.7031,  7.0464,  2.7277, -1.2428],
   [102.1, 12.7051, 11.6573, 12.2473, 12.8381, 13.1748, 13.3342, 13.3445, 13.1735, 12.6839, 11.7414, 10.0686,  8.0240,  4.4815, -0.5565, -3.9141],
   [104.8, 10.5212, 11.1192, 11.5332, 12.0572, 12.1952, 12.2813, 12.1609, 11.7326, 11.0294,  9.7283,  7.6835,  4.6418,  0.3466, -2.6766,  4.8503],
   [107.5, 10.1169, 10.1803, 10.2583, 10.7012, 10.3581, 10.6259,  9.8662,  8.8658,  7.8836,  6.2554,  3.8998, -0.2700, -0.1418,  0.1351,  0.5704],
   [111  ,  7.9977,  8.5553,  9.1121,  8.5407,  8.3457,  8.0751,  7.2129,  6.5307,  5.0709,  2.7927, -2.6289,  0.3138, -0.5040, -1.2682,  0.1856]
 ])
 function posterior(x,y){
   const p=seatStations(y),u=x/1.5
   const i=Math.floor(u),a=u-i,b=1-a
   return (p[i]*b**3+p[i+1]*(4-6*a*a+3*a**3)
     +p[i+2]*(4-6*b*b+3*b**3)+p[i+3]*a**3)/6
 }
 const trunk=contour([
 [81,17.53,9.916,-.61],[85.8,18.29,10.32,-.577],
 [89.44,18.324,10.596,-.531],[93.69,17.107,10.527,-.306],
 [96.6,15.67,10.158,-.143],[100,13.88,9.727,.222],[104.77,11.48,9.42,.493],[108.64,9.841,9.276,.48],
 [110.84,9.304,9.48,.478],[113.76,9.306,9.6,.502],[117.1,9.668,9.743,.482],[121.7,10.57,9.573,.292],
 [125.3,11.491,9.46,-.153],[129.5,11.782,9.46,-.218],[133.5,12.126,9.14,-.54],
 [136.5,12.37,8.58,-.64],[138.81,12.53,7.71,-.74],[140.74,11.83,6.62,-.82],
 [142.1,9.43,5.89,-.87],[143.84,6.67,5.12,-.82],[145.48,4.72,4.46,-.84],[147.1,4.14,3.92,-.83]])
 // Stations hold the forward ease, side allowance and share carried
 // across the centre zip. The panel follows one broad arc, with a
 // shallow upper slope and more of the volume below the crest.
 const support=contour([
  [102,0,0,.77],[108,.033,.027,.742],[112,.113,.112,.696],
  [114.19,.226,.171,.615],[116.77,.421,.245,.571],[118.95,1.062,.296,.521],
  [120.51,1.927,.357,.457],[121.86,2.762,.408,.44],[123.49,3.56,.467,.469],
  [125.12,3.918,.439,.508],[126.87,3.893,.421,.526],[128.65,3.556,.396,.572],
  [130.89,2.79,.36,.606],[132.82,1.943,.306,.656],[135.86,.914,.206,.692],
  [138.96,.214,.063,.772],[141.36,.05,.02,.81],[144.16,0,0,.81]])
 const abdominalWall=(h,X)=>.483*G(h-98.01,6.324)*G(X,7.31)+.258*G(X-3.24,2.48)*G(h-109.3,8.53)-.174*G(X,1.551)*G(h-103.9,8.95)
 // Cut the adjacent layers against the same two belt paths.
 // The top and bottom edges remain buried when the spine bends.
 const waistAt=t=>98.83+7.08*sin(PI*t)**1.52+2.09*t
 const harnessAt=a=>{
   const t=(a-.385)/.615
   return 104.14-6.83*t+.662*sin(t*PI)
 }
 const exitBelt=(a,y,d)=>mix(.032,d,smooth(waistAt(a)+.82,waistAt(a)+2.71,y))
 function weightAt(s,h,u){
  const thigh=s<0?50:51
  if(h<66)h<19?anchor(thigh+2,thigh+11,smooth(16,8,h)):anchor(thigh,thigh+2,smooth(54.8,39.5,h))
  else if(h<101.02){
   const inner=1-smooth(.015,.23,min(u,1-u))
   const back=smooth(.5,.72,u)*smooth(1,.92,u)
   // Give the hip weights a zero-slope start on the common femur.
   // Both tendons reach the groin inside the first shared ring.
   const start=66.17+4.92*(1-inner)*(1-.713*back)
   const belt=smooth(start,93-11*inner-4.74*back,h)
   anchor(thigh,0,belt)
  }else anchor(0,1,smooth(100,127,h))
 }
 function surface(s,u,h,pad=0){
   weightAt(s,h,u)
   const t=TAU*u,a=PI*u-.194*sin(t)
   const sn=sin(t),cs=-cos(t),m=sin(a),f=cos(a)
   let x=0,z=0,dx=0,dz=0
   const lumbarProfile=h>60&&h<114?sacral(h)[0]:0
   if(h<94){
     let [w,d,c,k]=leg(h)
     // Tibial ridge, gastrocnemius, patella, the two vasti and rear fold.
     let front=max(0,sn),rear=max(0,-sn)
     // The medial belly ends lower. The fibular head sits just
     // behind the outside of the hinge. Let the soleus narrow into
     // the Achilles independently from the tibial plane in front.
     const ridge=cs+.146+.0072*(h-36.)
     const shin=front*(.317*G(ridge,.249)*G(h-32.35,11.38)+.244*G(cs-.381,.411)*G(h-36.4,7.26)
              +.168*G(cs+.129,.302)*G(h-41.86,2.016)-.063*G(cs+.437,.213)*G(h-37.,6.61))
     const calf=rear*(.826*G(h-33.901-.86*cs,6.585)*G(cs+.394,.47)+.731*G(h-37.096,4.991)*G(cs-.355,.399)
              -.109*G(cs+.045,.178)*G(h-40.27,4.32)+.138*G(cs-.043,.219)*G(h-23.7,6.494)
              -.146*G(h-26.214-.914*cs,5.211)*G(cs+.064,.752)*smooth(16.7,21.68,h))
     // Round the top edge of the patella and taper it into a shorter
     // inferior pole, between the condyles and the quadriceps tendon.
     const tip=h-47.21-.247*cs,pole=.036-.024*tip
     const cover=eva?.54:1.
     const cap=G(cs+pole,.303+.123*smooth(-2.71,.618,tip))*G(tip,2.064)
     const hollow=G(cs+.075,.421)*G(h-44.31-.27*cs,1.029)
     const knee=front*(.307*G(cs+.053,.662)*G(h-47.11,2.923)+cover*(.411*cap-.124*hollow
              +.139*G(cs-.57,.246)*G(h-46.8,1.95)+.121*G(cs+.558,.281)*G(h-45.89,1.74)
              -.118*G(cs-.36,.281)*G(h-50.36,2.11)))
              -rear*(.337*G(h-46.69,1.977)+cover*.104*G(cs-.021,.45)*G(h-45.94,3.32))
     const quad=front*(.574*G(cs-.271,.568)*G(h-63.95,10.97)+.653*G(cs+.591,.394)*G(h-52.62-.86*cs,3.939)
               +cover*(.214*G(cs-.682,.338)*G(h-57.36,5.79)+.179*G(cs+.092,.23)*G(h-53.2,5.678)))
     const fold=.013*sin(h*2.42+cs*1.68)*G(h-46.54,3.01)*rear+.009*sin(h*2.13+cs*4.7)*G(h-50.9,3.21)
     const lat=.204*G(h-68.1,11.03)*G(cs-.936,.5)-.161*G(h-52.7,3.02)*G(cs-.963,.361)
             +.253*G(h-51.76,3.26)*G(cs+.937,.32)+.161*G(h-46.41,1.816)*G(cs-.907,.41)
             +.382*G(h-33.706,5.009)*G(cs+.853,.49)+.225*G(h-37.72,4.945)*G(cs-.823,.418)
             +cover*(.16*G(cs-.942,.276)*G(h-43.377,1.684)*rear+.117*G(cs+.954,.311)*G(h-45.76,1.543)
               -.142*G(cs+.889,.414)*G(h-40.94,3.24)+.127*G(cs+.852,.43)*G(h-24.717,4.157))
     // Let the lower leg taper into the boot below the shin insert.
     // Keep a little width over the heads of the tibia and fibula.
     if(!eva){
       // The two heads of the calf resolve into a narrower, longer
       // soleus. Keep the shin plane straight down to the boot edge.
       const soleus=G(h-26.892,6.694)*smooth(14.9,20.,h)
       w+=.151*G(h-21.644,7.2)*smooth(12.2,17.1,h)+.193*G(h-47.99,5.753)
          +soleus*(.113-.078*cs)
       d+=.428*rear*soleus*G(cs+.113,.829)
         +.181*rear*G(h-35.91,5.442)*G(cs-.238,.837)
         -.128*G(h-44.17,3.181)*rear
       // Let the front of the thigh flatten as it meets the top of
       // the kneecap. Carry that volume on the outer thigh instead.
       const thigh=smooth(41.74,51.6,h)*smooth(85.7,71.3,h)
       w+=thigh*(.214+.129*cs)*G(h-68.21,11.2)
       d-=thigh*((.915+.162*G(h-57.87,8.23))*front+.302*rear)
       d-=front*.327*G(h-47.14,6.64)
     }
     x=c+(w+lat+fold+.042*G(h-77,9)*max(0,cs))*cs
     z=k+(d+shin+knee+quad+calf+fold)*sn
     if(h>60){
       // The crease wraps from the adductors and fades out before the
       // side plane. The outer thigh stays smooth through the junction.
       const foldAt=79.61-.048*(x-5.281)+.039*(x-5.281)**2
       const crease=.468*G(h-foldAt+.38,1.256)*G(x-5.364,4.693)
       const glute=lumbarProfile+k-d+.448*G(h-foldAt-2.312,2.931)*G(x-6.173,3.87)
       const mask=smooth(60,72,h)*rear**1.73*(1-.32*smooth(9,16,x))
       z-=mask*(glute*(.97+.03*G(cs,.55))-crease)
       z+=.226*rear*G(h-73.31,6.045)*G(cs+.33,.372)
     }
     if(h<23.93){
       // Conceal the shin and its seam allowances inside the boot shaft.
       const fit=eva?mix(.767,1,smooth(19.24,23.93,h)):mix(.711,1,smooth(10.62,16.27,h))
       x=mix(c,x,fit);z=mix(k,z,fit)
       pad*=eva?mix(.801,1,smooth(19.24,23.93,h)):mix(.682,1,smooth(10.62,15.86,h))
     }
     dx=cs;dz=sn
   }
   if(h>=81.99){
     let [w,d,c]=trunk(h),X=w*m,front=max(0,f),back=max(0,-f)
     // The molded section is continuous through the centre zip and
     // rolls out under the arm. Its depth varies with the rib cage,
     // giving the bias panel a broad bearing surface in three-quarter.
     const [lift,spread,bridge]=support(h+1.29*smooth(107.,117.4,h)*(1.-smooth(127.,137.3,h))),q=m*m
     const section=.606+q*(3.831+q*(-4.562+1.361*q))
     const bust=lift*anterior(f,.39)*(section+(bridge-.606)*(1-q)**4+.006*q*q)
     const hem=-.065*G(h-118.14-.057*(X-6.52)**2,1.683)*G(X-6.63,5.58)
     const clavicle=.228*G(h-138.92-.231*X+.017*(X-8)**2,.803)*G(X-7.02,4.08)
                   -.175*G(h-140.69,1.61)*G(X-5.94,4.61)-.227*G(h-140,1.23)*G(X,1.16)
     const ribs=.283*G(X-8.11,4.33)*G(h-115.7,5.92)-.18*G(X-10.64,2.37)*G(h-110.52,4.71)
     const abdomen=abdominalWall(h,X)
     const hip=.266*G(h-94.4-.58*X,3.3)*G(X-12.7,3.39)
     const scapula=.817*G(X-7.58+(h-130)*.104,4.14)*G(h-131,7.3)-.48*G(X,1.83)*G(h-127,13.5)
     // A fitted panel bridges the sacrum. Below it the cloth follows
     // two rounded muscle masses that blend into the thigh sections.
     const round=smooth(96.7,86,h)
     const stern=G(X,2.1)*.664+G(X,4.24)*.323
     const seat=(lumbarProfile+c-d*.873)*G(X-7.42,8.64)*smooth(108,95,h)-round*stern
     const lumbar=-.323*G(h-106,8.81)*G(X,6.94)-.286*G(X,1.64)*G(h-110,14.65)
     const wrinkle=.017*sin(h*2.52+X*.83)*G(h-109.6,4.11)*m+.012*sin(h*4.32-X*1.26)*G(h-121.86,1.86)*front
     // A broad change of curvature at the axillary fold carries the
     // load down into the lower ribs. The side plane is faired over
     // the outer panel even where the shape is seen from above.
     const sidePlane=G(X-10.378,3.128)
     const upperPlane=G(h-138.267,3.504)*smooth(143.17,139.13,h)*(1-smooth(4.87,12.34,X))
     const chestWall=front*(.237*G(h-123.04,3.76)*G(X-7.008,4.71)
                     +.283*G(h-131.678,4.59)*G(X-10.887,4.41)
                     +.042*G(h-136.659,4.36)*G(X-3.63,7.28)+.073*upperPlane
                     +.315*G(h-132.411,4.786)*G(X-3.813,7.95)-.094*G(h-124.65,3.18)
                     -.123*G(h-125.45,4.23)*G(X,3.56)
                     -.284*G(h-126.191,5.024)*sidePlane
                     +.701*G(h-118.772,3.642)*G(X-8.034,4.381))
     const chest=bust+chestWall+front*(hem+ribs+abdomen+hip+clavicle)
     // Broad anterior arc of the sternum. Carry the upper panel out
     // over the rib cage before it turns inward beneath the support.
     const keel=front*front*(1.921*G(h-125.93,7.64)+1.183*G(h-114.23,5.87))*(1-.12*m*m)*smooth(144.3,139,h)
     let Z=c+d*f+chest+keel-back*(scapula+seat+lumbar)+wrinkle*f
     X+=m*(spread*(.27+.73*smooth(-.41,.44,f))+.123*G(h-126.87,5.95)+.189*G(h-96.1,3.61)+wrinkle)
     // A pair of closed limb loops opens into a shared saddle at the pelvis.
     // Derivative at the centre lies in the sagittal plane below the junction.
     if(h<94){
       const v=clamp((h-82)/12),seam=1-smooth(.011,.221,min(u,1-u))
       // Concentrate the vertical tangent at the shared fork. A broad
       // square root here shears the front rows in a unilateral lift.
       const medial=mix(seam,seam*seam*seam,.89*smooth(-.26,.32,sn))
       const stitch=mix(smooth(0,1,v),sqrt(v)*(1.5-.5*v),medial)
       // The join follows the anatomical midline. Do not let the two
       // leg loops cross when their inner thighs close during a step.
       x=mix(x,X,stitch);z=mix(z,Z,stitch)
       dx=mix(dx,m,stitch);dz=mix(dz,f,stitch)
       // The cloth spans the inside of the thigh in physical space.
       // A direct blend by angular index leaves a groove between the
       // centreline and the quadriceps as these sections open. In a
       // horizontal section interpolate squared depth from the common
       // seam to the high point of the thigh, with zero slope at x=0.
       if(u<.249999&&h>82&&x<8.83){
         const [,radius,lateral,origin]=leg(h)
         const belly=abdominalWall(h,0)
         const centre=mix(origin,c+d+belly,sqrt(v)*(1.5-.5*v))
         const beta=clamp(x/lateral)
         const round=.032+.087*smooth(.012,.548,v)
         const r=beta*beta*(1+round)/(beta+round)
         const arc=origin+sqrt(mix((centre-origin)**2,radius*radius,r*(2-r)))
         const ease=smooth(82.021,83.67,h)*smooth(93.44,90.77,h)*smooth(8.83,4.44,x)
         z=mix(z,arc,ease)
       }
     }else{x=X;z=Z;dx=m;dz=f}
   }
   if(u>.5&&h>73&&h<100){
     // Follow each side in physical coordinates from the inner return
     // to the greater trochanter. A rounded saddle meets the centre seam.
     const span=7.693+.051*(h-85)-.69*smooth(90.1,96.7,h)
     const ease=smooth(78.46,83.86,h)*smooth(99.6,88.47,h)
     const medial=smooth(.532,.732,u)*ease
     const edgeDist=hypot(max(0,-sn),sqrt(max(0,h-82))*.16)
     const crease=.549*G(x,1.873)*smooth(95,82,h)+.216*G(x,2.49)
     const sphere=-lumbarProfile+(.078-.017*smooth(86,95,h))*(hypot(x,1.587)-span)**2+crease+.109*G(h-81.53+.301*(x-8),3.116)*G(x-11.23,3.601)
     z=mix(z,sphere,medial*smooth(0,.55,edgeDist))
     // A continuous panel under transverse tension spans the high
     // sacrum. Release that tension below the fold into the two legs.
     z-=medial*smooth(0,.34,edgeDist)*G(x,4.241)*(1.028*G(h-92.49,6.21)+.578*G(h-85.74,4.73))*smooth(80.26,84.59,h)
   }
   // The lower abdomen rolls into the oblique inguinal line. Keep
   // the high hip out at the sides while the upper leg passes behind
   // the front of the pelvis. Fade the return into the quadriceps.
   if(h>64&&h<125&&z>0){
     // As the pattern turns over the leg the convergence of the
     // adductors makes a shallow diagonal, independent of the zip.
     const hollow=h-83.379-.618*x-.021*x*x
     const dart=-.355*G(hollow,1.71)*G(x-6.189,5.12)
     const thigh=.317*G(hollow+3.642,3.695)*G(x-10.717,5.188)
                +.104*G(h-74.158-.873*x,4.36)*G(x-5.78,3.131)
     const lower=G(h-93.748-.119*(x-6.),6.022)
     const femoral=G(h-86.387-.127*(x-9.),8.618)
     const top=G(h-106.1,7.673)*G(x,11.32)
     const iliac=.865+.135*G(x-8.563,4.861)
     const face=smooth(0,8.112,z)*smooth(64,74,h)*smooth(125,117,h)
     z+=face*(dart+thigh+.822*top-.991*G(h-108.391,5.82)*G(x,8.74)*smooth(99.96,105.67,h)-iliac*(1.817*lower+.518*femoral)
            +.313*G(h-109.23,6.596)*G(x,9.238)
            +.734*G(h-81.46-.351*(x-6.66),7.265)*G(x-8.78,6.39))
   }
   if(h>56.&&h<85.&&z>0){
     // The rectus femoris runs from the hip to the patella. Carry its
     // shallow convexity past the side insert instead of pinching it
     // at the first thigh section below the pelvis.
     const m=G(x-9.48,6.536)*smooth(1.6,7.6,z)
     const q=h-72.068-.081*(x-9.48)
     z+=m*(.922*G(q,5.063)-.237*G(h-78.48,2.911)-.191*G(h-63.23,4.76))*smooth(56.,61.,h)*smooth(85.,81.,h)
   }
   // Follow the posterior fibres diagonally from the lateral hip
   // into the proximal thigh. The centre return drops into a short
   // fold while the outer plane merges with the iliotibial band.
   if(h>63&&h<110&&u>.5){
     const back=smooth(.96,6.076,-z)*smooth(63,72,h)*smooth(110,100,h)
     const side=G(x-13.316,4.19)
     const band=G(h-81.47-.731*(x-9.),4.62)
     const high=G(h-90.479+.139*(x-9.),5.67)
     const inner=G(x-6.241,4.872)
     // Round the inferior edge from the inner thigh out. As the
     // crease ends laterally the fabric follows a longer, shallower arc.
     const rim=.251*G(h-82.038-.048*(x-6.276)**2,3.611)*G(x-6.369,4.638)
     z+=back*(side*(.091*band-.231*high)-inner*.127*G(h-84.973,3.89)-rim
              +.08*G(h-75.36,4.57)*G(x-7.061,3.53)
              -.13*G(h-84.256-.123*(x-8),3.671)*G(x-4.412,3.92))
   }
   // Blend from the centre join to the lateral contour in physical
   // space. Both sides keep the same width, waist and thigh axes.
   if(!eva&&u>.5&&h>61&&h<104){
     const y=fitHeight(h)
     const back=smooth(1.2,7.9,-z)*smooth(61,70,h)*smooth(104,98,h)
     x+=back*smooth(5.14,14.91,x)*.307*G(y-94.986,6.635)
     // Fix the join of the two legs, easing the inside return as
     // the fibres turn up from the thigh toward the rear yoke.
     const blend=smooth(0,1.656,x)*smooth(16.25,12.89,x)*smooth(74,80,y)*smooth(107.61,101.11,y)
     if(blend>0)z=mix(z,-posterior(x,y),back*blend)
     z-=back*.2*G(x-9.971,6.26)*G(y-78.629,5.41)*smooth(84,76,y)
   }
   // Let the contour widen gradually below the high belt. Shape
   // the side of the iliac crest without changing seat projection.
   if(h>67&&h<114){
     x+=smooth(9.853,17.37,x)*(.242*G(h-82.72,7.61)-.872*G(h-92.246,7.684))
   }
   if(!eva && h>69 && h<87){
     // The two tubes become one at h=82. In the tangent plane at
     // the join, height increases along the inseam and decreases
     // across it. Use the same saddle on all four charts. Below
     // the fork solve for x, above it solve for z. The shared
     // vertex and both branches of the seam coincide exactly.
     const radius=min(u,1-u)
     const a=smooth(77.42,80.48,h)*smooth(86.53,82.76,h)*smooth(.125,.036,radius)
     if(a>0){
       const span=.536,forward=u<.5,k=forward?16.7:26.4
       const v=h-82,along=9.643*abs(sn)
       const across=span*along/sqrt(k)
       const X=hypot(across,span*sqrt(max(0,-v)))
       const Z=hypot(along,sqrt(max(0,v)*k))
       // Release the saddle into the full breadth of the front
       // lining as the panel rises, before it reaches the pubic arch.
       x=mix(x,X,a*(1.-(forward?smooth(.05,1.117,v):smooth(.41,2.735,v)*.4)))
       z=mix(z,-.69+(forward?Z:-Z),a*(forward?1-smooth(.09,2.435,v):1))
     }
     const adductor=G(h-76.962,4.153)*smooth(81.04,79.16,h)*G(radius*TAU,.706)
     x-=.097*adductor*smooth(.13,1.18,x)
     z+=.196*max(0,sn)*G(x-3.84,3.414)*G(h-78.59+.253*x,3.26)
   }
   if(eva){
     // The overgarment bridges the sternum and seat and floats above
     // the liner. Leave room along both sides of the inseam so the
     // inflated leg sections can pass one another in a stride.
     const lining=eva.ease(s,x,z,h,u)
     x+=lining[0]*dx;z+=lining[1]*dz
   }
   if(h>=82&&(u===0||u===1))x=0
   return [s*(x+pad*dx),h,z+pad*dz,u,h*.01]
 }
 // Project the finished shell onto a chest-local grid. The height of
 // the neckline varies around a ring, so resample each vertical seam
 // after tailoring, before walking across it. This keeps the guides
 // outside the raised yoke when the head turns over one shoulder.
 drape=new Float32Array(81*75*2)
 {
   // In the fitted yoke the widest point can be on either side of
   // the side seam. Intersect the entire contour at each height. An
   // overhang contributes to both limits, even if both intersections
   // lie on one panel. Empty cells are outside the cloth.
   const reached=new Uint8Array(81*75)
   const lastX=new Float32Array(81),lastZ=new Float32Array(81)
   for(let j=0;j<=256;j++){
     const u=j/256
     let prev=surface(1,u,96),row=0
     fitPilot(prev,0)
     for(let i=1;i<=139&&row<=80;i++){
       const p=surface(1,u,96+.38*i)
       fitPilot(p,0)
       while(row<=80&&106+.5*row<=p[1]){
         const r=clamp((106+.5*row-prev[1])/max(1e-5,p[1]-prev[1]))
         const x=mix(prev[0],p[0],r),z=mix(prev[2],p[2],r)
         if(j&&x!==lastX[row]){
           const lo=max(0,Math.ceil(4*min(lastX[row],x)))
           const hi=min(74,Math.floor(4*max(lastX[row],x)))
           for(let col=lo;col<=hi;col++){
             const q=(col*.25-lastX[row])/(x-lastX[row])
             const depth=mix(lastZ[row],z,q),key=row*75+col
             if(!reached[key]){
               drape[2*key]=drape[2*key+1]=depth
               reached[key]=1
             }else{
               drape[2*key]=max(drape[2*key],depth)
               drape[2*key+1]=min(drape[2*key+1],depth)
             }
           }
         }
         lastX[row]=x;lastZ[row]=z
         row++
       }
       prev=p
     }
   }
 }
 // Parametric tailoring tools. The trims and folded edges use the same
 // skin weights as the material underneath, including across a flexed knee.
 function strip(fn,paint,mat,nu=24,nv=68,height=.085){
   grid(nu,nv,(u,t)=>fn(u,t,height*sin(PI*u)**.38*sin(PI*t)**.25),paint,mat,false,k=>{
     // Orient the patch relative to the local axis of its limb.
     const b=V[k+7],s=Math.sign(V[k]),x=V[k],h=V[k+1],z=V[k+2]
     let origin=0,mid=-.47
     if(b===21||b===43){origin=s*13.17;mid=-.37}
     else if(b===3||b===4||b===25||b===26){
       const a=spline(arm,h-4.12)
       origin=s*(a[2]-2*smooth(87,136,h));mid=a[3]
     }else if(b>=50&&h<87){
       origin=s*(h>16?leg(h)[2]:12.5)
       if(b===61||b===62)return V[k+5]
     }else if(b>=5&&b<50){origin=s*23;mid=2.6}
     return V[k+4]*(x-origin)+V[k+6]*(z-mid)
   })
 }
 // Pass the ring structure of flexible piping to the GPU. The table
 // stores one record for each cross-section along a seam, in order.
 function seam(fn,width,col,mat=metal,steps=65,sides=6){
   const start=n
   tube(t=>fn(t).slice(0,3),width,col,mat,steps,sides)
   const table=stitchData[+pressurized],pitch=sides+1
   let moving=false
   for(let j=0;j<=steps;j++){
     const k=16*(start+j*pitch)
     const a=V[k+7],w=V[k+14]
     if(a===0||a===50||a===51||a===3||a===25||a===4||a===26||a===21||a===43||w>0&&w<1){
       moving=true
       break
     }
   }
   if(!moving)return
   for(let j=0;j<=steps;j++){
     const i=table.length>>2
     const radius=typeof width==='function'?width(j/steps):width
     const pack=sides+(Math.round(65536*radius)<<8)
     table.push(start+j*pitch,pack,j===0?i:i-1,j===steps?i:i+1)
   }
 }
 // On a cut panel, texture coordinates measure centimetres across and
 // along the pattern. A fold at U=0 or width is shaded as a rolled welt
 // and receives a line of lock stitches. No floating overlay geometry.
 const facingPanel=(fn,width,length)=> (u,t,d)=>{
   const p=fn(u,t,d)
   return [p[0],p[1],p[2],u*width,t*length,width]
 }
 let leftChart=0
 function boundPanel(fn,paint,mat,nu,nv,height,width,length){
   strip(facingPanel(fn,width,length),paint,mat,nu,nv,height)
 }

 for(const s of [-1,1]){
   const P=(u,y,d=0)=>surface(s,u,y,d)
   // Force a shared sample at 82 cm. Weld the normals of the inner seam.
   const start=n,cols=192,rows=376
   guideData[4*(7+(pressurized?0:2)+(s>0?1:0))]=start
   const mainPanel=(u,t)=>{
     const bottom=eva?7:11.37
     let h=t<=202/rows?bottom+(82-bottom)*t*rows/202:82+(145.18-82)*(t*rows-202)/(rows-202)
     // Space the samples along the rising seam, whose depth
     // is proportional to the square root of the height.
     if(h>82&&h<87.57&&min(u,1-u)<.133){
       const v=h-82
       h-=v*(1-smooth(.567,5.57,v))*smooth(.133,.033,min(u,1-u))*2.11/(2.11+v)
     }
     const p=P(u,h)
     return [p[0],p[1],p[2],u*41.55,h,-1]
   }
   // Fair the lining on the cut grid. Below the fork a ring wraps
   // around the leg. Above it we meet the mirrored half of the
   // pelvis. The two cuts change neighbours exactly at the fork.
   const rise=16,width=22,stride=width+1,nodes=stride*(2*rise+1)
   const fair=new Float64Array(nodes*2*3),next=new Float64Array(fair.length)
   if(!eva){
     for(let h=0;h<2;h++)for(let j=-rise;j<=rise;j++)for(let i=0;i<=width;i++){
       const p=mainPanel(h?1-i/cols:i/cols,(202+j)/rows)
       fair.set(p.slice(0,3),3*(h*nodes+(rise+j)*stride+i))
     }
     next.set(fair)
     for(let it=0;it<14;it++){
       for(let h=0;h<2;h++)for(let j=1-rise;j<rise;j++)for(let i=0;i<width;i++){
         if(!i&&!j)continue
         const id=3*(h*nodes+(rise+j)*stride+i)
         const a=0.674*smooth(width,3,i)*smooth(rise,4,abs(j))*smooth(.83,5.9,hypot(i,j))
         for(let c=0;c<3;c++){
           if(!c&&!i&&j>0)continue
           const k=id+c
           const left=fair[i?k-3:j<0?k+(1-2*h)*3*nodes+3:k+3]
           const mean=.25*(left+fair[k+3]+fair[k+3*stride]+fair[k-3*stride])
           next[k]=mix(fair[k],mean,a)
         }
       }
       fair.set(next)
     }
   }
   grid(cols,rows,(u,t)=>{
     const p=mainPanel(u,t)
     const i=Math.round(min(u,1-u)*cols),j=Math.round(t*rows)-202
     if(!eva&&i<width&&abs(j)<rise){
       const k=3*((u>.5?nodes:0)+(rise+j)*stride+i)
       p[0]=fair[k];p[1]=fair[k+1];p[2]=fair[k+2]
     }
     return p
   },eva?eva.lining:bodyColor,knit,false,s)
   // Fixed material sections in centimetres on the finished pattern.
   // Use the same topology after skinning, even in a tucked pose.
   const heights=[130.5,117.5,95.7,80.7,52.7,40.7]
   heights.forEach((h,key)=>{
     let row=start
     for(let j=1;j<=rows;j++){
       const z=start+j*(cols+1)
       if(abs(V[z*16+1]-h)<abs(V[row*16+1]-h))row=z
     }
     stations[+pressurized].push({key,side:s,start:row,count:cols+1})
   })
   for(let j=0;j<=rows;j++){
     let k=(start+j*(cols+1))*16,l=k+cols*16
     if(j<202){
       adjacent[k>>2]=adjacent[l>>2]=s>0?k/16+1:l/16-1
       adjacent[(k>>2)+1]=adjacent[(l>>2)+1]=s>0?l/16-1:k/16+1
       let v=unit([V[k+4]+V[l+4],V[k+5]+V[l+5],V[k+6]+V[l+6]])
       V.set(v,k+4);V.set(v,l+4)
     }else{
       for(let i of [k,l]){
         const yz=hypot(V[i+5],V[i+6])
         V[i+4]=0
         V[i+5]=yz>.0001?V[i+5]/yz:-1
         V[i+6]=yz>.0001?V[i+6]/yz:0
       }
     }
   }
   // The two chart boundaries have opposite parameter directions. Sample
   // the adjoining half across the centre line for the posed normals.
   if(s<0)leftChart=start
   else for(let j=202;j<=rows;j++){
     const a=leftChart+j*(cols+1),b=start+j*(cols+1)
     for(let v of [a,b]){
       adjacent[v*4]=b+1
       adjacent[v*4+1]=a+1
       adjacent[(v+cols)*4]=a+cols-1
       adjacent[(v+cols)*4+1]=b+cols-1
     }
   }
   if(eva){eva.panels(s,P);continue}
   // The front inlay winds outside the support zones. The binding of
   // the higher wing runs into the collar, clear of the arm opening.
   // A narrow centre stays almost parallel across the front. The
   // shoulder markings are laid out along the loaded cloth in cm and
   // then sampled back into the two half-ring charts.
   const bib=[[98,.039,.164],[104,.071,.235],[110,.078,.339],
    [114,.077,.384],[117,.0725,.408],[120,.0686,.429],[123,.0672,.435],
    [126,.0667,.428],[129,.0678,.406],[132,.0701,.371],[135,.0715,.33],
    [139,.0701,.268],[142,.074,.204],[144,.054,.128]]
   const bibAt=contour(bib)
   // Close the exposed ends of shell, inlay and braid in the same
   // turned seam. Offset along the front after cutting so every cord
   // follows its own tapered facing under the welt.
   const intoCollar=p=>{
     p[2]-=.472*smooth(142.758,143.248,p[1])
     return p
   }
   const bodiceHeight=(u,t)=>99.26+44.38*t+(3.91*u+.583)*(1-t)**2
   const bodice=(u,t,d=0)=>{
     const y=bodiceHeight(u,t)
     const [left,right]=bibAt(y)
     const a=mix(left,right,u)
     return intoCollar(P(a,y,exitBelt(a,y,d+.058)))
   }
   const flank=(u,t,d=0)=>{
     const exit=mix(.239,.648,u)
     const y0=waistAt(exit)+1.191
     // Carry the spacer knit beneath the shoulder facing all the
     // way up to the neck. A diagonal cut left lining between them.
     const y=103.36+36.74*t+u*(1.32+1.88*t)+(y0-103.36-1.32*u)*smooth(.241,0,t)
            +(3.83-2.53*u)*smooth(.836,1,t)
     const start=bibAt(y)[1]+.004
     const a=mix(start,.648-.061*smooth(116.,134.,y),u)
     return P(a,y,exitBelt(a,y,.049+d))
   }
   boundPanel(flank,soft,mesh,41,94,.071,10.8,37.4)
   // One shaped facing over the clavicle. Its short leading edge
   // tucks into the stand, then goes round the sleeve head and
   // beneath the back yoke. The tape is sewn on the curved edge.
   const shoulderLine=contour([[.216,143.43],[.245,141.41],[.28,139.85],
    [.317,139.02],[.356,139.19],[.435,140.37],[.491,140.71],
    [.551,140.13],[.615,138.68]])
   const facing=(u,t,d=0)=>{
     const a=.216+.399*t
     const y=mix(shoulderLine(a)[0],143.86+.47*t,u)
     const bed=smooth(0,.057,u)*smooth(143.3,142.29,y)*smooth(.61,.55,a)
     return P(a,y,.078+(.123+d)*bed+.031*sin(PI*u)-.139*smooth(.861,1,u))
   }
   boundPanel(facing,[.062,.101,.126],mould,20,74,.047,3.34,13.51)
   seam(t=>facing(.029,t,.013),.045,edge,mould,87)
   seam(t=>facing(.121,t,.031-.107*(2*t-1)**62),.031,champagne,metal,87)
   // Hold a nearly constant apparent stripe width on the lateral
   // slope, then taper continuously through the waist.
   const outerStripe=contour([[103,.201,.214],[108,.211,.267],[111,.239,.3001],
    [114,.2651,.3239],[117,.2764,.3305],[120,.2864,.3356],[123,.2894,.3344],
    [126,.2798,.3256],[129,.2615,.3117],[132,.2315,.2895],[135,.1922,.2559],
    [138,.1439,.2075],[140,.1131,.1751],[141,.1062,.1662],
    [142.1,.1036,.1608],[143.75,.071,.103]])
   // Narrow the facing across the chest and soften its turn beneath
   // the arm. The waist retains a wider ceramic closure at the belt.
   const bladeAt=h=>{
     const [a,b]=outerStripe(h)
     const u=smooth(104.12,114.82,h)*smooth(143.71,137.,h)
     return [a+u*(.022+.012*G(h-121.3,7.9)),b+u*(.004-.003*G(h-130.,5.16))]
   }
   // Cut the darker side cloth on the same bias as the white binding.
   // The change of finish sits beneath the facing for its whole length.
   const twill=(u,t)=>{
     const h=bodiceHeight(u,t)
     const [lo,hi]=bibAt(h),[a,b]=bladeAt(h)
     const side=smooth(mix(a,b,.31),mix(a,b,.69),mix(lo,hi,u))
     return [.033+.013*side,.247-.074*side,.251-.042*side]
   }
   boundPanel(bodice,twill,glaze,58,141,.121,10.3,48.7)
   for(const u of [0,1])seam(t=>bodice(u,t,u?.064:.043),u?.081:.048,u?edge:pewter,metal,134)
   const wing=(u,t,d=0)=>{
     const y=103.27+40.28*t+u*(2.31-2.64*t)
     const [start,end]=bladeAt(y)
     const a=mix(start,end,u)
     // The inlay is fused flatter where the cloth is under tension.
     const tension=smooth(112.2,122.44,y)*smooth(138.27,131.31,y)
     return intoCollar(P(a,y,exitBelt(a,y,.207+d*(1-.424*tension))))
   }
   boundPanel(wing,[.729,.788,.797],ceramic,27,154,.074,2.86,49.3)
   for(let u of [0,1])seam(t=>wing(u,t,.024),.064,u?pewter:edge,metal,125)
   // Lay fine cords on the local crown of the strip. A constant
   // offset here lifts the ends away from the tapered panel.
   const onFacing=(fn,u,t,height,rise)=>fn(u,t,height*sin(PI*u)**.38*sin(PI*t)**.25+rise)
   seam(t=>onFacing(wing,.84,.04+.954*t,.074,.012),.022,champagne,metal,133)
   seam(t=>onFacing(wing,.733,.072+.198*t,.074,.013),.025,oxide,metal,45)
   // Turn the inlaid stripe back into the foil at both ends. Let
   // the relief diminish where the inlay is rolled under the facing.
   const hilo=(t,d=0)=>{
     const h=103.98+32.61*t
     const lap=smooth(0,.095,t)*smooth(1,.892,t)
     const u=bladeAt(h)[0]-(.016+.017*G(h-119.,7.12))*lap
     return P(u,h,.137+.061*lap+d)
   }
   seam(t=>hilo(t,.013),t=>.023+.021*sin(PI*t)**.34,champagne,metal,131)
   // A thin bonded stay follows the lower ribs. Flatten both ends
   // before they enter the placket and side facing. A finite slope
   // across the tape keeps the outer corners flat during a deep tuck.
   const under=(u,t,d=0)=>{
     const h=115.371+(.196+.184*sin(PI*t))*u+.674*t+1.835*t*t
     const lo=bibAt(h)[0],hi=bladeAt(h)[0]-.003
     const seat=.145+.046*smooth(0,.519,t)
     const rise=4*u*(1-u)*(.009+.032*sin(PI*t))
     return P(mix(lo+.001,hi-.001,t),h,seat+rise+d)
   }
   strip(under,[.048,.113,.129],mould,9,57,0)
   seam(t=>under(.135,t,.008),.026,soft,mould,57)
   seam(t=>under(.925,t,.009),.022,coal,mould,53)
   seam(t=>onFacing(bodice,.043,.044+.949*t,.121,.016),.031,coal,metal,143)
   if(s<0){
     // Seat the insignia across the ivory inlay. Derive the tangent
     // frame from the finished chest so a printed letter cannot inherit
     // the changing shear of the two pattern coordinates below it.
     const grade=fitPilot
     const sample=(u,t)=>{
       const p=P(.277-.148*u,136.69+1.37*t+.457*(1-u))
       grade(p,0)
       return p.slice(0,3)
     }
     const origin=sample(.5,.5)
     const X=unit(sub(sample(1,.5),sample(0,.5)))
     const Z=unit(cross(X,sub(sample(.5,1),sample(.5,0))))
     const Y=cross(Z,X)
     // The yoke entries still need tangent neighbours for arm raises.
     anchor(0,1,1)
     fitPilot=()=>{}
     const tag=(x,y,d)=>{
       const crown=.064*(x+.224*y)**2+.009*y*y
       return add(origin,add(mul(X,x-.176*y),add(mul(Y,y-.248),mul(Z,d-crown))))
     }
     // Buried leather gasket, brushed die, narrow champagne keyline.
     const opening=[0,0,2.086,.496,.099]
     hardwarePlate(tag,[0,0,2.658,.801,.217],-.157,.264,.062,edge,mould,opening,80)
     hardwarePlate(tag,[0,0,2.593,.742,.176],.212,.368,.043,[.249,.308,.354],metal,opening,80)
     hardwarePlate(tag,[0,0,2.521,.676,.12],.345,.394,.019,champagne,metal,
                   [0,0,2.452,.609,.073],80)
     // Pad the label inside the recess, through the reverse of the rim.
     grid(54,16,(u,t)=>{
       const x=u*2-1,y=1-t*2
       const p=tag(2.16*x,.556*y,.357-.031*(x**14+y**8))
       return [...p,(1041+988*u)/2048,(527+251*t)/1600]
     },pearl,26,false,-1)
     for(let side of [-1,1]){
       const fast=(x,y,d)=>tag(2.273*side+.813*x-.582*y,.582*x+.813*y,d)
       hardwarePlate(fast,[0,0,.105,.105,.104],.344,.381,.014,edge,mould,null,24)
       hardwarePlate(fast,[0,0,.078,.078,.077],.37,.415,.018,pewter,metal,null,24)
       hardwarePlate(fast,[0,0,.056,.013,.011],.4,.417,.006,edge,mould,null,16)
     }
     fitPilot=grade
   }
   // Press a shallow bellows into the spacer knit. Shorten the
   // first and last rows and draw their ends down into the cloth.
   for(let j=0;j<9;j++){
     const span=.349+.353*sin(PI*j/12)
     const dart=(v,t,d=0)=>{
       const u=.06+t*span
       const h=.206+.0241*j+.055*t+.0142*(v-.521)+.0051*sin(PI*t)
       const end=smooth(0,.128,t)*smooth(1,.857,t)
       const crown=.071*(sin(PI*u)**.38)*(sin(PI*h)**.25)
       const b=.102*end*sin(PI*v)**1.45
       return flank(u,h,crown+b+d-.014*(1.-end))
     }
     strip(dart,[.061,.081,.093],mould,8,20,0)
     seam(t=>dart(.568,t,.007),t=>.007+.032*sin(PI*t)**.56,j===0?oxide:coal,j===0?metal:mould,20)
   }
   const belt=(u,t,d=0)=>{
     const rolled=smooth(0,.067,u)*smooth(1,.934,u)
     const bed=.109+.207*rolled+.081*sin(u*PI)
     return P(t,waistAt(t)+u*2.34,bed+d)
   }
   boundPanel(belt,edge,mould,21,149,0,2.31,42.55)
   for(const u of [.061,.939])seam(t=>belt(u,t,.019),.061,pewter,metal,141)
   seam(t=>belt(.716,.029+.942*t,.021),.042,champagne,metal,151)
   // Two welted keepers capture the webbing just beyond the clasp.
   // Cut them normal to the strap as it climbs over the hip.
   const keeperLoop=(v,t,d=0)=>{
     const a=.111+.031*(v-.5)-.044*(t-.5)
     const h=waistAt(a)+2.738*t-.199
     const roll=smooth(0,.096,t)*smooth(1,.904,t)
     const crown=.054*sin(t*PI)+.055*sin(v*PI)
     return P(a,h,.137+(.296+crown+d)*roll)
   }
   boundPanel(keeperLoop,[.103,.138,.146],mould,10,22,0,1.161,2.28)
   for(const v of [.028,.972])seam(t=>keeperLoop(v,t,.008),.032,coal,metal,23)
   // Two rear shoulder yokes extend into narrow lumbar stays.
   const dorsum=[[102,.704,.945],[109,.634,.937],[116,.606,.922],
    [125,.622,.926],[132,.588,.931],[138,.582,.936],[142,.604,.937],[144,.739,.925]]
   const back=(u,t,d=0)=>{
     const y=101.66+40.64*t+(4.69*(1-t)-.633*t)*(1-u)
     const [start,end]=spline(dorsum,y)
     const a=mix(start,end,u)
     const roll=smooth(0,.042,u)*smooth(1,.956,u)
     return P(a,y,exitBelt(a,y,mix(.008,.083,roll)+d))
   }
   boundPanel(back,[.032,.194,.216],glaze,46,106,.128,11.48,42.32)
   for(let u of [.018,.96])seam(t=>back(u,t,.039),.063,u>.5?pewter:coal,metal,112)
   const vanes=[[105,.028,.051],[112,.048,.127],[119,.076,.21],[126,.12,.29],
     [131,.112,.357],[135,.102,.493],[138,.15,.67],[142,.185,.863]]
   const returnWing=(u,t,d=0)=>{
     const y=105.18+37.4*t-1.6*sin(PI*t)*u
     const [lo,hi]=spline(vanes,y)
     const roll=smooth(0,.087,u)*smooth(1,.921,u)
     const base=.128*(sin(PI*mix(lo,hi,u))**.38)
     return back(mix(lo,hi,u),.015+.911*(y-105.18)/37.4,
       mix(base-.018,.124,roll)+d-.103*smooth(138.15,141.47,y))
   }
   boundPanel(returnWing,pearl,ceramic,26,94,.092,3.97,40.)
   for(let u of [.026,.969])seam(t=>returnWing(u,t,.041),.061,u>.5?pewter:edge,metal,101)
   seam(t=>returnWing(.826,.137+.861*t,.067),.034,champagne,metal,84)
   // The rear yoke has a folded hem at either end. Both wings run
   // between the lining and the lower gold piping, continuing under
   // the collar. Keep their facing down under the upper seam allowance.
   const arch=(u,t,d=0)=>{
     const shoulder=sin(PI*u)
     const bottom=136.425-.875*shoulder+.804*u
     const crown=144.82+.189*u-.151*shoulder
     const h=mix(bottom,crown,t)
     const roll=smooth(0,.062,t)*smooth(1,.921,t)
     const selvage=smooth(0,.043,u)*smooth(1,.965,u)
     const hem=mix(.164,.423,roll*selvage)
     // Align the two edges against the spine rails as the upper
     // back narrows. The last row rolls inward beneath the collar.
     const phi=Math.asin(.782/trunk(h)[0])
     let a=phi
     for(let j=0;j<3;j++)a-=(a-.194*sin(2*a)-phi)/(1.-.388*cos(2*a))
     const intoRail=.103*smooth(.914,1,u)*smooth(140.,143.37,h)
     const hide=.222*smooth(143.02,143.921,h)+intoRail
     return P(mix(.591-.022*t,1.-a/PI,u),h,hem+d-hide)
   }
   boundPanel(arch,coal,mould,64,33,.075,12.59,7.31)
   seam(u=>arch(u,.034,.081),.068,pewter,metal,96,8)
   seam(u=>arch(u,.119,.045),.041,champagne,metal,96,8)
   seam(u=>arch(.042+.925*u,.899-.054*sin(PI*u),.035),.032,leather,mould,84,8)
   // Recess each vent with both ends tucked under the facing.
   for(let j=0;j<6;j++){
     const lead=.201+.136*(j/5)**1.47
     const vane=(u,t,d=0)=>{
       const f=.291+.053*j
       const bend=.011*sin(PI*t)*(1-j*.124)
       const end=smooth(0,.071,t)*smooth(1,.94,t)
       const height=.139+.087*end+.019*sin(PI*t)
       return back(mix(lead,.937,t),f+.041*u-.064*t+bend,height+d)
     }
     strip(vane,edge,mould,8,40,.071)
     seam(t=>vane(.788,.012+.976*t,.058),t=>.016+.047*sin(PI*t)**.51,coal,metal,40,8)
     seam(t=>vane(.215,.059+t*.816,.084),t=>.011+.026*sin(PI*t)**.43,j===5?oxide:leather,metal,33)
   }
   // Start the front rail on the outside of the instep. Its leading
   // edge pencils out as it meets the belt above the iliac crest.
   const railAt=contour([[9,.295,.426],[18,.292,.483],[27,.316,.494],
     [36,.361,.484],[44,.393,.479],[48,.407,.475],[53,.376,.473],
     [61,.338,.472],[71,.297,.465],[79,.274,.46],[84,.254,.456],
     [90,.231,.445],[96,.234,.404],[101,.248,.368],[106,.262,.338]])
   // The laminated panels finish on opposite sides of the knee.
   // A matte, bias-cut bridge carries the stretch between them.
   const kick=(u)=>45.29-4.24*u+.746*sin(PI*u)
   const lap=(u)=>49.68+5.46*u-.843*sin(PI*u)
   const rail=(u,y,d=0)=>{
     const [a,z]=railAt(y)
     return P(mix(a,z,u),y,.069+d)
   }
   for(let j=0;j<2;j++){
     const panel=(u,t,d=0)=>rail(u,j?mix(lap(u),105.21,t):mix(11.86,kick(u),t),d)
     const rows=j?121:75
     boundPanel(panel,petrol,glaze,32,rows,.105,6.43,j?58.0:31.)
     for(let u of [0,1])seam(t=>panel(u,t,.058),.07,edge,mould,rows)
     seam(t=>panel(.958,t,.109),.046,pewter,metal,rows)
     seam(t=>panel(.107,j?t*.994:.206+.794*t,.122),.038,champagne,metal,rows)
     seam(u=>panel(u,1-j,.054),.081,coal,mould,32)
     seam(u=>panel(.079+.844*u,j?.006:.989,.11),.037,pewter,metal,25)
   }
   const jointWeave=(u,t,d=0)=>rail(u,mix(kick(u),lap(u),t),d-.034)
   boundPanel(jointWeave,[.058,.084,.095],mesh,29,43,.061,3.61,11.33)
   seam(t=>jointWeave(.995,t,.051),.048,edge,mould,41)
   seam(t=>jointWeave(.014,t,.048),.051,edge,mould,41)
   // Curve the inlay around the hip socket instead of cutting across
   // the inguinal fold. A long diagonal releases the lower edge.
   const inlayAt=contour([[66.91,.744,.037],[71,.678,.116],[77.7,.582,.212],
    [82.27,.524,.249],[86.1,.481,.281],[91,.401,.278],[95,.327,.296],
    [99,.262,.348],[104.88,.218,.391]])
   const bladeInlay=(u,t,b=0)=>{
     const y=66.91+37.3*t+(3.24*(1-t)**2+.886*t)*u
     const [a,z]=railAt(y),[lo,opening]=inlayAt(y)
     return P(mix(a,z,lo+u*opening),y,.194+b-.093*smooth(.922,1,t))
   }
   boundPanel(bladeInlay,pearl,ceramic,21,101,.091,2.27,38.2)
   for(let i of [0,1])seam(t=>bladeInlay(i,t,.051),.05,i?champagne:coal,metal,95)
   // The knit expands over the bony side of each knee. Its outer edge
   // continues around the thigh into the lumbar yoke.
   const gussetEnd=y=>.596+.037*G(y-58.7,13.61)+.105*smooth(71,95,y)+.084*smooth(93,105,y)-.046*G(y-88.35,5.68)
   // Share the junction of the calf dart and the rear knee facing
   // by height. Their curved top edges have different lengths.
   const rearEdge=h=>{
     const t=(h-14.6)/52.
     return mix(.602+.047*sin(t*PI*1.71)+.024*t,gussetEnd(h),smooth(.581,.918,t))
   }
   const medialEdge=h=>{
     const t=(h-14.6)/47.4
     return mix(.84+.025*sin(t*PI),.715,smooth(.47,1.,t))
   }
   const sidePanel=(u,t,b=0)=>{
     const y=mix(39.56-5.14*u+.737*sin(PI*u),105.24-2.26*u,t)
     const z=railAt(y)[1]
     return P(mix(z+.002,rearEdge(y),u),y,.048+b)
   }
   boundPanel(sidePanel,[.065,.101,.134],mesh,42,183,.089,8.64,68.6)
   seam(t=>sidePanel(1,t,.057),.065,coal,mould,189)
   seam(t=>sidePanel(.073,.243+.757*t,.083),.032,champagne,metal,141)
   seam(u=>sidePanel(u,0,.047),.057,coal,mould,44)
   seam(u=>sidePanel(.091+.818*u,.007,.113),u=>.023+.013*sin(PI*u),pewter,metal,37)
   // A single sweep carries the inset from the outer thigh under
   // the lumbar yoke. Give it a narrower waist around the hip.
   const sweepAt=contour([[58,.715],[66,.715],[71,.749],[74.5,.739],
     [78.7,.714],[82.67,.688],[86,.679],[90,.706],
     [94,.759],[98,.819],[102,.865],[106,.894]])
   const seatEnd=y=>sweepAt(y)[0]
   const seatPanel=(u,t,d=0)=>{
     const y=mix(66.6-4.6*u,102.98-2.311*u,t)
     const begin=gussetEnd(y)+.002
     const end=seatEnd(y)
     const a=mix(begin,end,u)
     const panelDepth=.059+d+.006*(1-smooth(0,.086,t))
     return P(a,y,mix(panelDepth,.024,smooth(harnessAt(a)-.261,harnessAt(a)+.681,y)))
   }
   boundPanel(seatPanel,[.049,.143,.172],knit,41,107,.068,7.94,37.5)
   seam(t=>seatPanel(1,t,.029),.052,leather,mould,110)
   seam(t=>seatPanel(.045,t,.068),.039,pewter,metal,105)
   const inset=(u,t,d=0)=>{
     const w=.041+.373*sin(PI*t)**1.32+.139*t
     return seatPanel(.084+u*w,.066+.929*t,d+.121)
   }
   boundPanel(inset,[.044,.211,.244],glaze,14,83,.061,2.97,34.)
   seam(t=>inset(1,t,.021),.036,champagne,metal,83)
   // The back buckle feeds a shallow chevron across the hip.
   // Let both tapes meet in a mitre below the belt.
   const backLine=contour([[0,94.694],[.235,95.31],[.524,95.745],
     [.738,95.308],[.899,93.827],[1,92.312]])
   const lowH=t=>backLine(t)[0]
   const acrossBack=(t,y)=>mix(.9999,gussetEnd(y)+.009,t)
   const reinforce=(u,t,d=0)=>{
     const y=mix(lowH(t)+.082,harnessAt(acrossBack(t,100))+1.833,u)
     const a=acrossBack(t,y)
     const shift=.187+.081*smooth(.39,.97,t)
     return P(a,y,mix(.016,d+shift,smooth(harnessAt(a)+.442,harnessAt(a)-.362,y)))
   }
   boundPanel(reinforce,[.036,.081,.108],mesh,38,94,.061,8.44,16.71)
   const bridle=(u,t,d=0)=>{
     const width=1.114+.274*G(t-.641,.264)
     const y=lowH(t)+width*(u-.493)
     const a=acrossBack(t,y)
     const pad=.279+.063*smooth(0,.61,t)+.006*smooth(.76,.966,t)
     const high=smooth(harnessAt(a)+.136,harnessAt(a)-.498,y)
     return P(a,y,mix(.017,pad+d,high))
   }
   boundPanel(bridle,[.056,.103,.132],knit,16,111,.075,1.712,16.83)
   seam(t=>bridle(.024,t,.031),.053,edge,mould,110)
   seam(t=>bridle(.943,t,.039),.042,leather,mould,110)
   seam(t=>bridle(.153,.018+.982*t,.079),.032,champagne,metal,114)
   seam(t=>bridle(.878,.024+.976*t,.077),.026,pewter,metal,114)
   const keeper=(x,y,d)=>{
     const h=lowH(1)+y-.749*x*s
     return P(gussetEnd(h)+.012+.0169*x*s,h,d+.325).slice(0,3)
   }
   const slot=[0,0,.245,.759,.125]
   hardwarePlate(keeper,[0,0,.549,1.147,.239],-.229,.087,.074,edge,mould,slot,36)
   hardwarePlate(keeper,[0,0,.468,1.086,.182],.006,.182,.055,[.255,.319,.368],metal,slot,40)
   hardwarePlate(keeper,[0,0,.397,1.013,.135],.171,.201,.012,champagne,metal,[0,0,.356,.972,.106],32)
   const rearDart=(u,t,b=0)=>{
     const h=14.6+52*t-u*4.6*t
     return P(mix(rearEdge(h),medialEdge(h),u),h,.057+b)
   }
   boundPanel(rearDart,leather,mould,31,145,.061,5.7,54)
   seam(t=>rearDart(1,t,.034),.052,coal,glaze,137)
   seam(t=>rearDart(0,t*(34.42-14.6)/52,.039),.056,coal,mould,58)
   seam(u=>rearDart(u,1,.039),.067,coal,mould,41)
   // The line on the medial side of the boot runs up to a dart on the
   // inner thigh. Join the pattern pieces at the knee, never mid-patella.
   const stay=(u,t,d=0)=>{
     const h=14.83+(34.08+.739*u)*t
     const merge=smooth(.56,1,t),end=.013+.041*G(.41,.336)
     const inside=mix(.139-.034*sin(t*PI*.813),.133-.5*end,merge)
     return P(inside+mix(.027,end,merge)*u,h,.049+d+.01*merge)
   }
   strip(stay,edge,mould,7,111,.061)
   seam(t=>stay(.61,t,.067),.034,pewter,metal,113)

   // Wrap a bias cut from under the topline of the boot to the outer
   // edge of the quadriceps. No projecting shell over the kneecap.
   const cutLine=contour([[15,.166,.279],[21,.157,.284],[31,.172,.312],
     [36,.19,.331],[41,.204,.351],[44,.197,.368],[48,.181,.38],
     [51,.186,.366],[54,.204,.338],[57,.225,.321],[61,.248,.31]])
   const greave=(u,t,d=0)=>{
     const h=12.66+43.29*t+(3.86*u+1.29*sin(PI*u))*t*t
     const [a,z]=cutLine(h)
     const turn=mix(a,z,u)
     const release=smooth(.892,1,t)
     return P(turn,h,.059+.018*sin(PI*t)-.031*release+d*(1-.8*release))
   }
   boundPanel(greave,[.058,.139,.163],knit,40,121,.071,5.84,48.11)
   for(let x of [0,1])seam(t=>greave(x,t,.039),t=>(x?.058:.043)*(1-.535*smooth(.947,1,t)),x?coal:edge,mould,129)
   seam(t=>greave(.906,.04+.954*t,.095),t=>.035-.018*smooth(.952,1,t),pewter,metal,116)
   seam(u=>greave(u,1,.041),.024,coal,mould,45)
   // Form a tapered outer shin rail. The two hems meet the woven
   // zone below the patella on a long diagonal.
   const shin=(u,t,d=0)=>{
     const h=12.76+(23.34+5.11*u+1.19*sin(PI*u))*t
     const [a,b]=cutLine(h)
     return P(mix(a,b,.135+u*.694),h,.162+d)
   }
   boundPanel(shin,[.048,.19,.199],glaze,24,71,.11,3.48,26.1)
   for(let x of [.02,.97])seam(t=>shin(x,t,.079),.041,x<.1?coal:pewter,metal,81)
   seam(t=>shin(t,.993,.074),.053,leather,mould,32)
   seam(t=>shin(.183,.124+.826*t,.118),.032,champagne,metal,76)
   // A second skin of flexible twill, interrupted by flat channels.
   const tendon=(u,t,d=0)=>{
     const h=36.52+5.11*u+1.19*sin(PI*u)+t*(17.77-1.38*u)
     const [a,z]=cutLine(h)
     const release=smooth(.81,1,t)
     return P(mix(a,z,.133+.692*u),h,.153-.103*release+d*(1-.697*release))
   }
   boundPanel(tendon,[.074,.117,.126],mould,32,73,.087,4.11,18.35)
   seam(t=>tendon(.99,t,.043),t=>.041-.019*smooth(.876,1,t),soft,mesh,68)
   for(let t of [.041,.082,.123,.893,.932,.971]){
     const channel=(u,v,d=0)=>tendon(.021+.966*u,t+.019*v,.112+d)
     strip(channel,edge,mould,29,5,.032)
     seam(u=>channel(u,.93,.022),.035-.013*smooth(.899,1,t),t>.9?coal:soft,metal,31)
   }
   // Thin rounded landing patch. Cut on the same bias as the tendon
   // panel, between the channels. Preserve the shape of the cap below it.
   const skid=(u,t,d=0)=>{
     const a=2*u-1,b=2*t-1
     const x=a*sqrt(1.-.534*b*b),v=b*sqrt(1.-.213*a*a)
     const p=tendon(.484+.436*x+.033*v,.506+.327*v-.027*x,.143+d)
     return [p[0],p[1],p[2],x*1.77,v*5.75,-4]
   }
   strip(skid,[.099,.164,.168],mould,35,51,.073)
   for(let i of [0,1])seam(t=>skid(i,t,.009),.035,edge,mould,45)
   for(let j=0;j<2;j++)seam(u=>skid(u,j,.007),.034,edge,mould,23)
   // Two low-profile latches tie the tapered rail to the knee
   // facing. Their sockets follow the seam as the joint flexes.
   for(let j=0;j<2;j++){
     const stud=(u,t,d=0)=>{
       const a=2*u-1,b=2*t-1
       const x=a*(1.-.151*b**4),v=b*(1.-.194*a**4)
       const h=43.911+6.06*j+.731*v+.233*x+.128*sin(.72*PI*x)
       const line=cutLine(h)[1]
       return P(line+.023+.042*x+.007*v,h,.177+d)
     }
     strip(stud,leather,mould,26,12,.083)
     const lock=(u,t,d=0)=>stud(.063+.873*u,.123+.758*t,.076+d)
     strip(lock,pewter,metal,24,14,.063)
     const catchFace=(u,t,d=0)=>lock(.038+.918*u,.104+.799*t,.047+d)
     strip(catchFace,soft,glaze,22,12,.054)
     seam(u=>catchFace(.173+.664*u,.497,.071),.084,edge,mould,18)
     seam(u=>catchFace(.275+.413*u,.497,.144),.038,j?champagne:oxide,metal,16)
     for(let i of [0,1])seam(t=>catchFace(.133+.748*i,.386+.217*t,.044),.034,pewter,metal,6)
   }
   // The pull of each short row fades at the two bound edge tapes.
   // Crown the rib and sink its underside into the same base pattern.
   for(let j=0;j<8;j++){
     const rib=(u,t,b=0)=>{
       const r=sin(PI*u),pad=smooth(0,.158,u)*smooth(1,.842,u)
       const h=42.298+.847*j+.596*t+(.726-.046*j)*r+.283*u
       const turn=mix(rearEdge(h),medialEdge(h),.079+.842*u)
       const lift=.107*sin(PI*t)**1.32*pad
       const p=P(turn,h,.106+.039*pad+lift+b)
       return [p[0],p[1],p[2],33*turn,h,-2-lift]
     }
     strip(rib,[.062,.089,.107],mesh,33,8,0)
     seam(t=>rib(.019+.962*t,.986,.022),t=>.021+.017*sin(PI*t),coal,mould,34)
   }
   // A diagonal stretch insert bridges the two shin rails, clear of
   // the boot. Four pressed ribs share one backing. The short ends
   // turn into the side seams, taking the coloured cord with them.
   const gaiter=(u,t,d=0)=>{
     const height=15.537+1.998*(.5-.5*cos(PI*t))+u*(2.614-.249*t)
     const inside=.147-.034*sin((height-14.83)/34.53*PI*.813)
     const a=mix(inside,railAt(height)[1]-.008,t)
     const roll=smooth(0,.062,t)*smooth(1,.954,t)
     const edge=smooth(0,.099,u)*smooth(1,.906,u)
     const shin=smooth(.147,.189,a)*smooth(.389,.264,a)
     const ridge=max(0,cos(TAU*(u-.21)/.194))**1.042
     const bed=.173+.111*shin+.046*edge
     return P(a,height,mix(.044,bed+d+.069*edge*ridge*roll,roll))
   }
   boundPanel(gaiter,[.042,.068,.084],mould,46,44,0,2.46,6.64)
   seam(t=>gaiter(.21,.022+.954*t,-.005),t=>.009+.031*sin(t*PI)**.382,oxide,metal,48,8)
   for(const u of [.027,.969])seam(t=>gaiter(u,t,.009),.036,edge,mould,48)
 }
 // Arms are lofted through the elbow. Each wrist has a rotating cuff,
 // a separate metacarpal envelope and fully skinned finger segments.
 // Across the exposed arm, use the soft tissue profile on either
 // side of the humerus and radius. Stations are [height, half-width,
 // half-depth, lateral drift, forward drift]. The low point of the
 // triceps sits above the elbow and the extensor mass below it.
 const bareArm=contour([
   [89.1,2.194,2.861,0,0],[92,2.491,3.153,.021,-.036],
   [95.67,2.91,3.297,.098,-.055],[98.68,3.205,3.372,.157,-.078],
   [100.83,3.329,3.336,.202,-.098],[103.54,3.144,3.095,.087,-.064],
   [105.36,3.058,3.053,0,-.014],[107.21,2.864,3.057,-.049,.012],
   [109.5,2.919,3.252,-.029,.089],[113.19,3.31,3.605,.083,.084],
   [117.51,3.557,3.884,.149,-.045],[120.47,3.52,4.049,.193,-.047],
   [124.73,3.508,4.199,.164,-.049],[127.71,3.573,4.449,.153,-.049],
   [130.8,3.521,4.635,.032,-.023]
 ])
 const arm=[
 [79.7,2.01,2.72,23,2.7],[82.8,2.13,2.66,22.96,2.46],[86,2.21,2.83,22.53,2.21],
 [91,2.54,3.17,21.91,1.88],[97,3.04,3.63,20.69,1.08],[100.5,3.07,3.56,20.18,.82],
 [103.51,2.91,3.13,19.66,.47],[105.33,2.91,3.05,19.36,.26],[108.16,2.89,3.36,18.92,.16],
 [113,3.09,4.01,18.25,.21],[118.9,3.44,4.36,17.69,.32],[124,3.54,4.5,17.04,.29],
 [128,3.69,4.72,16.54,.1],[132.2,4.21,5.04,16.03,-.24],[134.91,4.25,5.23,15.43,-.41],
 [136.8,4.01,4.94,15,-.54],[138.45,3.55,4.24,14.59,-.63],[139.85,2.26,2.73,14.09,-.71],[140.57,.06,.09,13.77,-.78]]
 for(const s of [-1,1]){
  let b=s<0?3:25
  const A=(u,h,d=0)=>{
    let a=u*TAU,f=cos(a),r=sin(a),[w,l,x,z]=spline(arm,h)
    if(h<113)anchor(b+1,b,smooth(99.2,112.2,h))
    else anchor(b,b+18,smooth(114.,126.,h))
    let muscle=.49*G(h-119,5.94)*G(r+.16,.54)+.32*G(h-132.2,4.06)*G(r-.52,.57)
    let elbow=-.314*G(h-106.74-.34*r,.85)*max(0,f)+.312*G(h-105.92,1.28)*max(0,-f)
    let ridge=.193*G(h-98.87,4.73)*G(r-.79,.62)+.165*G(h-118,5.94)*G(r-.78,.33)
    ridge-=.228*G(h-125.77-2.72*f,2.33)*G(r-.827,.44)
    const reach=clamp((h-81)/53.75)
    const offset=2.08*(1-(1-reach)**1.36)
    const narrow=.934-.067*smooth(111,134,h)+.094*G(h-104.94,5.64)+.066*G(h-117.4,6.32)
    let span=(w+ridge)*narrow,depth=(l+elbow+muscle)*.949
    if(eva)d+=eva.armEase(s,h,u)
    else if(h>89.1&&h<130.8){
      const [width,height,shift,sweep]=bareArm(h)
      const y=h-105.41,mask=smooth(89.1,94.81,h)*smooth(130.8,127.97,h)
      // Forearm muscles arise on opposite sides at different
      // heights. Let their axes spiral as the radius crosses the ulna.
      const ext=G(y+4.57-1.944*f,4.675)*G(r-.877,.514)
      const flex=G(y+6.718+1.707*f,4.844)*G(r+.869,.429)
      const ulna=G(r+.357+.038*y,.429)*G(y+6.571,6.135)*max(0,-f)
      const arch=G(y-10.256-1.42*r,5.476)
      const lateral=G(y-5.74-1.683*f,3.413)*G(r-.824,.419)
      const clasp=G(h-121.164-1.58*r,1.105)
      // The upper arm has a long straight inside tendon, while the
      // outside edge of the deltoid rolls past the armband.
      const deltoid=G(y-18.12-2.37*f,4.032)*G(r-.852,.545)
      const seam=G(y-14.43-4.663*f,2.445)*G(r-.816,.367)
      const fossa=G(y-.71+2.081*r,1.039)*G(r+.18,.729)
      const tendon=G(y-2.706+.712*r,2.583)*G(r+.338,.429)
      const point=G(y+.512+.367*r,1.453)*G(r+.189,.571)
      const dimple=G(y+.241+.692*f,1.538)*G(r-.791,.425)*max(0,-f)
      const inner=G(y-.641+.152*f,2.038)*G(r+.975,.278)
      const curl=G(y-.463+.66*r,.911)*max(0,f)
      span=mix(span,width-0.123*G(h-117.657,6.881)+.159*ext+.042*flex+.077*lateral+.229*deltoid
        -.111*seam-.094*clasp-.138*dimple+.135*inner,mask)
      depth=mix(depth,height-.054*clasp-.117*ulna-.021*seam
        +max(0,f)*(.207*arch*G(r+.212,.47)+.208*ext-.131*curl+.153*flex-.078*fossa)
        +max(0,-f)*(.287*point-.13*tendon-.142*dimple+.139*G(y-9.21-2.8*r,4.775)*G(r-.42,.43)),mask)
      x+=mask*shift
      z+=mask*sweep
    }
    return [s*(x-offset+r*(span+d)),h+3.32*(1-reach),z+f*(depth+d),u,h*.01]
  }
  if(!eva)grid(96,144,(u,t)=>A(u,mix(84.35,128.91+1.45*sin(u*TAU)-.72*cos(u*TAU)-(.327+.465*smooth(.03,.89,sin(u*TAU))),t)),[.844,.612,.491],2,true,s)
  // Each sleeve is a ring of cubic sections. Transport the hem and
  // its tangent with the arm, and the socket and its tangent with the
  // clavicle. This lets the inside seam open as the elbow rises.
  const sleeve=(u,t,d=0)=>{
    const a=TAU*u,r=sin(a),f=cos(a),inside=smooth(.15,-1,r)
    // Ease the cloth down at the high point of the deltoid. The hem
    // turns back upwards at the axilla to let the arm reach overhead.
    const taper=eva?0:(.5+.5*r)**2
    const drop=taper*(1.346+.158*f)
    const hem=128.29+1.45*r-.72*f-(eva?0:.327+.371*taper)-drop
    const thick=d+(eva?.126:.148)-.043*taper+(.133-.081*taper)*sin(t*PI)
    const pad=thick+(eva?1.31:0)
    const start=A(u,hem,thick)
    const end=[s*(11.2+1.5*r-1.1*r*r+.13*f),fitHeight(133.41+(6.93+pad-.73*inside)*r)-4.12,-.38+(5.54+pad)*f]
    end[1]-=shoulderDrop(end[0],end[1]+4.12)
    // Take the bulk out of the sleeve head. The cut slopes down from
    // the yoke and rolls forwards over the front of the deltoid.
    const crown=smooth(.12,.974,r)
    if(!eva){
      end[0]-=s*.162*f*f
      end[1]+=0.081*crown
      end[2]-=f*(.39+.323*smooth(.04,.96,-f))
    }
    const a1=add(start,[s*(-.016+(eva?.79:.334)*r),3.71+1.62*r-(eva?0:.413*crown+.146*(1-inside)),(eva?.754:.669)*f])
    const a2=add(end,[s*(3.23+(eva?.772:.528)*r-.52*inside),r*(eva?.581:.577-1.362*crown)+1.61*inside,(eva?.173:.254)*f])
    if(!eva){
      // Build the deltoid on the outside of the arm, and carry its
      // volume around to the front seam. Keep the armhole and cuff
      // fixed. The two tangents follow the arm and clavicle separately.
      const roll=smooth(-.487,.972,r)*(1.+.062*f)
      const breadth=smooth(-.73,.287,r)
      a1[0]+=s*(1.877*roll-.25*crown)
      a1[1]+=.91*drop+0.241*roll
      a1[2]+=1.18*f*breadth-.35*f*smooth(-.21,.481,r)
      a2[0]+=s*0.907*roll
      a2[1]+=.831*crown-.159*f*f*smooth(-.26,.053,r)+1.49*roll
      a2[2]+=f*0.869*breadth
    }
    const q=1-t,w=t*t*(3-2*t)
    // H and Y are the two sections' contribution to the bind position.
    // One vector times the difference of the frames recovers the exact
    // swept cubic in motion, without storing all four controls.
    const p=[],delta=[]
    for(let i=0;i<3;i++){
      const H=start[i]*q*q*q+3*t*q*q*a1[i]
      const Y=3*t*t*q*a2[i]+t*t*t*end[i]
      p[i]=H+Y
      delta[i]=w*H-(1-w)*Y
    }
    anchor(b+18,1,t)
    sleeveGuide=[...delta,u]
    return [...p,u,t]
  }
  if(eva)eva.sleeves(s,b,A,sleeve)
  else {
  // Turn the spacer knit under the yoke in one continuous chart. Keep
  // the bias cut on the lower half of the sleeve intact. The return
  // picks up the socket's exact tangent before it rolls into the lining.
  grid(104,64,(u,v)=>{
    const a=TAU*u,r=sin(a),f=cos(a)
    const turn=.284,t=v+turn*smooth(.51,1,v)
    const pitch=8.384+1.996*smooth(-.82,.746,r)
    const across=(u-.75)*28.74+.604*sin(2*a)*smooth(-.76,.03,r)
    const p=sleeve(u,min(1,t))
    if(t>1){
      const h=(t-1)/turn
      const q=sleeve(u,.995)
      const inset=[-s*(2.79+.382*r),r*(.971*smooth(.13,.96,r)-1.91)-1.47*smooth(.15,-1,r),-1.91*f]
      for(let i=0;i<3;i++)p[i]+=h*mix((p[i]-q[i])*turn/.005,inset[i],h)
      // The underlap conforms to the socket with a small amount of
      // give to the upper arm when the lining is under tension.
      weight=1-.027*h
      sleeveGuide=[0,0,0,u]
    }
    return [...p.slice(0,3),across,t*pitch,-1]
  },soft,mesh,true,s)
  grid(104,7,(u,t)=>sleeve(u,t*.006,-.319*t),edge,mould,true,s)
  // Bound hem. Narrow the outside edge beneath the badge.
  // The trim and fabric both turn with the diagonal cut of the sleeve.
  const bindingPoint=(u,t,d)=>{
    const a=TAU*u,r=sin(a)
    const width=.148-.051*r*r*smooth(-.09,.824,r)+.009*cos(a)
    return sleeve(u,.008+width*t,d)
  }
  grid(112,14,(u,t)=>{
    const p=bindingPoint(u,t,.021+.067*sin(t*PI)**.53)
    return [...p.slice(0,3),.028+1.369*t,u*(.307*95),2.21]
  },edge,mould,true,s)
  seam(t=>bindingPoint(t,.016,.063),.064,coal,mould,112)
  seam(t=>bindingPoint(t,.763,.089),.041,champagne,metal,112)
  // A dart runs down each side of the padded crown. Their converging
  // ends support the badge without carrying its weight on the cuff.
  const dart=t=>.506+.157*sin(PI*(t+.067))-.138*t
  const badgeU=.223,badgeT=.438,badgeW=.052,badgeH=.146
  const capPoint=(across,up,d=0,margin=1.)=>{
    const x=2*across-1,q=x*x
    const angle=.247+0.018*(up-.5)+x*(.222+.015*sin(PI*up)-.019*(up-.44))
    const height=mix(.171+.16*q+.03*q*q+.034*x,.884-.086*q-.031*x,up)
    const roll=smooth(0,.116,across)*smooth(1,.881,across)*smooth(.0,.171,up)*smooth(1.,.822,up)
    const inset=hypot((angle-badgeU)/badgeW,(height-badgeT)/badgeH)
    const flute=abs(x)-dart(up),side=smooth(.01,.16,flute)
    const loft=.206+.033*side+.029*sin(PI*up)-.123*G(flute,.072)
    const bed=loft*(.381+.619*smooth(.982,1.449,inset))+.014*G(inset-1.378,.22)
    return sleeve(angle,height,d+.041+min(margin,roll)*bed)
  }
  const corner=(u,t)=>{
    const x=2*u-1,y=2*t-1
    return [u-.066*x*y*y*(.265+.735*y*y),t-.119*y*x*x*(.312+.688*x*x)]
  }
  const capDye=(u,t)=>{
    const [a,b]=corner(u,t)
    const side=smooth(-.043,.043,abs(2*a-1)-dart(b))
    return [.035+.016*side,.217-.073*side,.237-.076*side]
  }
  grid(108,44,(u,t)=>{
    // Fade the padding along both edges independently. Using the
    // nearest edge gives the diagonal through each corner a hard ridge.
    const ease=x=>smooth(0.,.096,x)*smooth(1.,.904,x)
    const [a,b]=corner(u,t),margin=ease(u)*ease(t)
    const p=capPoint(a,b,0,margin)
    return [...p.slice(0,3),.58+13.4*a,b*7.24,14.56]
  },capDye,glaze,false,s)
  // Thin ceramic facings seat in the darts. Each strip turns back
  // under the binding at both ends and carries a line of fine piping.
  for(const wing of [-1,1]){
    const blade=(u,t,d=0)=>{
      const v=.04+.924*t
      const span=.025+.089*sin(PI*t)**.613
      const x=dart(v)+(u-.5)*span
      const fold=smooth(.0,.052,t)*smooth(1.,.94,t)
      const seat=fold*(.014+.085*sin(PI*u)**.59+d)-.056*(1-fold)
      return capPoint(.5+wing*.5*x,v,seat)
    }
    grid(12,36,(u,t)=>blade(u,t),[.709,.769,.779],ceramic,false,s*wing)
    seam(t=>blade(.979,.016+.965*t,.015),t=>.016+.032*sin(PI*t)**.47,edge,mould,38)
    seam(t=>blade(.061,.018+.957*t,.014),t=>.012+.022*sin(PI*t)**.47,champagne,metal,38)
  }
  // Run the tape all the way around the laminate, including the
  // little returns at either end of the cuff. Its outer edge carries
  // a row of lock stitches, with a satin cord along the inner edge.
  const perimeter=q=>{
    const v=6*q
    const [u,t]=v<2?[v*.5,0]:v<3?[1,v-2]:v<5?[(5-v)*.5,1]:[0,6-v]
    return corner(u,t)
  }
  // Offset in the tangent plane, then map back to the sleeve. A
  // fixed UV width pinches the tape to a thread at the rear corners.
  const rim=Array.from({length:241},(_,i)=>perimeter(i/240))
  const dir=rim.map(([a,b],i)=>{
    const [x,y]=rim[(i+239)%240],[z,w]=rim[(i+1)%240]
    const surface=(a,b)=>capPoint(a,b,0.,0.)
    const p=surface(a,b)
    const A=sub(surface(a+.001,b),p),B=sub(surface(a,b+.001),p)
    const normal=unit(cross(A,B))
    const outward=unit(cross(sub(surface(z,w),surface(x,y)),normal))
    const area=hypot(...cross(A,B))
    const component=(u,v)=>.001*(u[0]*v[0]+u[1]*v[1]+u[2]*v[2])/area
    return [component(cross(outward,B),normal),component(cross(A,outward),normal)]
  })
  const welt=(q,r,d)=>{
    const [a,b]=perimeter(q),[dx,dy]=dir[Math.round(240*q)]
    return capPoint(a+r*dx,b+r*dy,d,0.)
  }
  grid(10,240,(u,t)=>{
    const p=welt(t,.371*u-.045,-.024+.061*sin(u*PI)-.068*smooth(.776,1.,u))
    return [...p.slice(0,3),.426*(1-u),t*(.307*116),1.]
  },[.075,.138,.155],knit,false,s)
  seam(t=>welt(t,0,.021),.045,coal,mould,240)
  seam(t=>welt(t,.034,.046),.026,[.292,.367,.381],metal,240)
  // Enamel ID fixed to the sleeve, with two raised stitched binding rings.
  const seal=(u,t,d=0)=>{
    const a=TAU*u,r=sin(a),f=cos(a)
    const p=sleeve(badgeU+badgeW*s*r*t,badgeT+badgeH*f*t,.143+d)
    return [p[0],p[1],p[2],((s<0?1792:1280)+249*r*t)/2048,(256-249*f*t)/1600]
  }
  // Capture the badge in a turned fabric lip. The binding descends
  // through the coated sleeve at the outside of the raised border.
  const binding=[[.963,.022],[.984,.044],[1.013,.067],[1.032,.064],
    [1.049,.031],[1.058,-.021],[1.058,-.113]]
  grid(96,6,(u,t)=>{
    const [radius,d]=binding[Math.round(t*6)]
    return seal(u,radius,d).slice(0,3)
  },[.083,.114,.139],knit,true)
  grid(66,14,(u,t)=>seal(u,t,.052-.029*t*t),pearl,26,true,1,'start')
  for(let t of [1.,.937])seam(u=>seal(u,t,.046),t==1?.073:.031,t==1?edge:champagne,t==1?mould:metal,84)
  seam(u=>seal(u,1.037,.067),.019,pewter,metal,112)
  const band=(u,t,d)=>A(u,120.45+1.58*sin(TAU*u)+1.43*t,.058+d)
  strip(band,soft,mould,76,12,.11)
  for(let u of [.06,.95])seam(t=>band(t,u,.096),.075,champagne)
  seam(t=>band(t,.42,.136),.089,petrol,glaze)
  // The three enamel tabs fold over the central cord, with their
  // ends clinched beneath the two cords at the edges.
  for(let i=0;i<3;i++){
    grid(8,17,(u,t)=>{
      const width=.0086+.0012*sin(PI*t)
      const edge=smooth(0.,.121,u)*smooth(1.,.879,u)
      const fold=smooth(.0,.19,t)*smooth(1.,.812,t)
      const bridge=.091*G(t-.427,.163)
      return band(.167+.017*i+width*(u-.5),.061+.878*t,
        .051+fold*(bridge+.074+edge*(.04+.012*sin(PI*t))))
    },i===0?enamel:pewter,metal,false,s)
  }
  // Sweep the inner edge away from the crease. Keep the display
  // and its mounting gasket continuous over the rotating radius.
  const cuff=(u,t,d)=>{
    const phi=u*TAU
    const reach=15.59+1.948*sin(phi)-.771*max(0,cos(phi))**2
    return A(u,80.98+reach*t,.16+d)
  }
  // The lining turns back through the arm at each end. The ribs
  // seat in that roll, including beneath the curved display housing.
  grid(80,59,(u,t)=>{
    const v=clamp((t-.052)/.896)
    const lift=smooth(0,.052,t)*smooth(1,.948,t)
    const p=cuff(u,.117+.883*v+(.009-.018*v)*(1.-lift),mix(-.498,.121,lift))
    return [...p.slice(0,3),.054+15.22*v,u*(.307*57),15.33]
  },leather,knit,true,s)
  for(let t of [.119,.159,.892,.973,1])seam(u=>cuff(u,t,.118),t>.99?.139:.083,t==.973?oxide:t>.9?pewter:edge)
  const bracer=(u,t,d)=>{
    const lip=smooth(0,.062,t)*smooth(1,.942,t)*smooth(0,.053,u)*smooth(1,.947,u)
    return cuff(.228+(u-.5)*(.272+.115*sin(PI*t)),.135+.76*t,.082+.132*lip+d)
  }
  strip(bracer,petrol,glaze,36,53,.253)
  // A curved ceramic spine wraps around the glass at the leading edge.
  const over=(u,t,d=0)=>bracer(u,t,.253*sin(PI*u)**.38*sin(PI*t)**.25+.017+d)
  for(let u of [.03,.97])seam(t=>over(u,t,.021),t=>.039+.054*sin(PI*t)**.281,pewter,metal)
  const lip=(u,t,d=0)=>over(.046+u*(.089+.182*(2*t-1)**4),.033+.936*t,d)
  strip(lip,pearl,ceramic,12,56,.067)
  seam(t=>lip(.968,.043+.913*t,.043),.041,champagne,metal,47)
  instrument(s,(u,t,d)=>cuff(.185+(u-.5)*(.183-.022*t),.246+.511*t,.504+d),false)
  for(let j=0;j<7;j++){
    const g=t=>over(.689+t*.194,.239+.075*j+.043*t,.031)
    seam(g,.073,edge,mould,14)
    if(j<2)seam(t=>over(.706+t*.156,.242+.075*j+.034*t,.094),.038,screen,7,14)
  }
  }
  // glove, dorsal pads, seams and knuckles
  anchor(b+2)
  const palm=[[71.56,.12,.61,22.9,3.36],[72.42,1.11,3.18,22.99,3.01],[73.7,1.51,3.81,23,2.64],[75.75,1.63,3.91,23.04,2.73],[78,1.98,3.64,23.06,2.67],[80.32,2.09,2.98,23,2.61],[82.52,1.72,2.19,23,2.57]]
  const glove=(u,h,d=0)=>{
    let [w,l,x,z]=spline(palm,h)
    if(eva)d+=.248
    const fingerZ=z+(l+d)*sgnpow(cos(TAU*u),.794)
    const knuckle=eva?0:smooth(74.04,71.56,h)*(.469+.073*cos((fingerZ-2.62)*PI))
    return [s*(x+(w+d)*sgnpow(sin(TAU*u),.794)),h+knuckle,fingerZ]
  }
  grid(72,44,(u,t)=>{
    const p=glove(u,71.56+7.04*t)
    // Shorter fifth metacarpal. Follow its base up into the glove,
    // leaving the reinforcement on the dorsal side in place.
    if(!eva)p[1]+=1.12*smooth(2.98,.13,p[2])*smooth(75.51,72.13,p[1])
    return p
  },eva?eva.base:leather,mould,true,s)
  // One broad guard follows the knuckle arch. The softer material
  // between the four raised lands extends into the finger sleeves.
  // Distribute the dorsal channels between the knuckles, not at
  // equal angles around an oval. Both hems roll under the binding.
  const back=(u,t,d=0)=>{
    const z=(.896-1.792*u)*(1-.129*t)
    const a=Math.acos(sgnpow(z,1/.794))/TAU
    const x=(.977-z)/1.938
    const base=74.602+1.214*x*x-.218*x
    const h=mix(base-.149,78.459+.119*sin(TAU*a),t)
    const seat=smooth(0,.103,t)*smooth(1,.926,t)
    const flutes=G(u-.231,.035)+G(u-.503,.029)+G(u-.773,.035)
    const margin=smooth(0,.046,u)*smooth(1,.954,u)
    const crown=margin*(.146+.082*sin(t*PI)-.111*flutes)
    return glove(a,h,.023+seat*(.033+crown+d))
  }
  const guard=(u,t,d=0)=>{
    // Space the guards by the metacarpal heads, measured along Z.
    // Equal angles around an oval would crowd the end knuckles.
    const a=Math.acos(sgnpow(.969*(1.-2*u)+.008,1/.794))/TAU
    const crest=.5-.5*cos(8*PI*u)
    const edgeTurn=eva?0:.156*smooth(.858,1.,t)*smooth(.31,.5,abs(u-.5))
    const tray=.033+(eva?.059:.035)*crest+.081*t-edgeTurn
    const height=72.085+1.214*u*u+(eva?.361:.524)*(1.-crest)*(1-t)**3+2.517*t-.218*t*u
    let p=glove(a,height,d+tray)
    p[0]+=s*sin(PI*t)**.859*sin(PI*u)**.33*(eva?.189+.252*crest+.107*(1-t):.131+.103*crest+.064*(1-t))
    return p
  }
  if(eva)eva.palm(s,b,glove)
  else{
    boundPanel(back,petrol,glaze,68,30,0,6.64,4.29)
    for(let x of [0,1])seam(t=>back(x,t,.013),.047,pewter,metal,33)
    for(const u of [.231,.503,.773]){
      seam(t=>back(u,.061+.903*t,.035),t=>.011+.064*sin(PI*t)**.22,leather,mould,32)
      seam(t=>back(u,.168+.273*t,.102),t=>.008+.021*sin(PI*t)**.41,u===.503?champagne:pewter,metal,15)
    }
  }
  boundPanel(guard,eva?[.103,.144,.161]:leather,mould,72,27,.031,8.39,2.59)
  for(let j of [0,1,2,3]){
    const pad=(u,t,d=0)=>{
      const x=2*u-1,y=2*t-1
      if(eva)return guard((j+.5+.404*x*(1.-.187*y**4))/4.,.456+.37*y*(1.-.163*x**4),.05+d)
      const edge=.397*x*(1.-.176*y**4+.063*y)
      const centre=.479+.361*y*(1.-.188*x**4)+.024*x*(j-1.4)
      return guard((j+.5+edge)/4.,centre,.039+d+.04*(1.-x*x)*(1.-y*y))
    }
    boundPanel(pad,eva?pewter:coal,eva?ceramic:mould,eva?13:17,eva?14:18,.056,1.481,1.728)
    for(let v of [.49,.711])seam(u=>pad(.168+.664*u,v,.081),.031,edge,mould,8)
  }
  // Reinforced palm and thenar panel. Keep the grip surface flush.
  const grip=(u,t,d=0)=>{
    let a=.596+.316*u-.031*t-.063*t*t*u+.012*sin(t*PI)*u
    const h=73.147+4.313*t+.532*sin(PI*u)*t+.587*u*(1.-t)-.194*sin(PI*u)
    // Relief cuts let the two heel pads slide apart at the
    // proximal palmar crease as the heel is loaded.
    const cleft=G(t-.355-.102*u,.039)+G(t-.679+.251*u,.036)*smooth(.59,.37,u)
    const crown=.031*G(u-.471,.51)*G(t-.699,.42)
    // Keep the contact bed below the fingertips. Pad the outside
    // edge and the heel instead, with relief cut across each bend.
    let lift=.012+d+crown-.022*cleft
    if(!eva){
      const edge=min(u,1-u,t,1-t)
      const stitch=smooth(.026,.104,edge)
      const bolster=.134*G(t-.805,.146)*G(u-.317,.316)
        +.084*G(t-.191,.142)*G(u-.229,.171)+.066*G(u-.11,.09)
      lift+=stitch*(bolster*(1.-.822*cleft)-.026*cleft)
    }
    return glove(a,h,lift)
  }
  boundPanel(grip,[.124,.136,.143],mesh,36,31,.018,5.32,4.26)
  for(let v of [.021,.955])seam(u=>grip(u,v,.027),.029,coal,mould,38)
  if(eva)seam(t=>glove(t,78.396+.119*sin(t*TAU),.097),.077,pewter,metal,72)
  else seam(t=>{
    const a=.098+.819*t
    return glove(a,78.396+.119*sin(a*TAU),.034-.137*(2*t-1)**24)
  },t=>.036+.028*sin(PI*t)**.411,pewter,metal,72)
  // A single gusset begins on the final row of the palm and returns
  // below the gauntlet cuff. Bone b+17 expresses the palm in the same
  // bind coordinates as the forearm. The two copies of the edge agree.
  const joint=(u,t,d=0)=>{
    const a=u*TAU,ax=sin(a),az=cos(a)
    const g=glove(u,78.6),c=A(u,84.96,-.102)
    const slope=t*(1-t)*4.
    const dip=eva?.13:.071
    const ridge=slope*(.064*cos(TAU*(t*3.51-.119*ax))-.041*sin(9.62*t-az)-dip)
    const x=mix(g[0],c[0],t)+s*(ridge+d)*ax
    const z=mix(g[2],c[2],t)+(ridge+d-.258*slope)*az
    anchor(b+1,b+17,1.-smooth(0,1,t))
    return [x,mix(78.6+3.32,c[1],t),z]
  }
  grid(72,47,(u,t)=>joint(u,t),leather,mould,true,s)
  for(let t of [.284,.576]){
    seam(u=>joint(u,t,.04),.066,soft,knit,72,8)
  }
  // Ease the last rings into the rounded fingertip. Uniform length
  // sampling would leave an angular cap at the end of the pad.
  const capTime=(t,a)=>{
    const f=max(0,(t-a)/(1-a))
    return t+(1-a)*f*f*(1.-f)
  }
  // Each nail has its own frame on the final phalanx. In centimetres:
  // width, length including a short free margin, transverse radius,
  // fleshy tip half-width, axial roll in turns, bias toward one side.
  // Reference for width and curvature: doi:10.5999/aps.2015.42.6.753.
  const nailPattern=[
    [1.069,1.371,.761,.675,-.008,-.026],
    [1.111,1.421,.759,.693,-.002,-.011],
    [1.029,1.334,.701,.638, .007, .016],
    [ .836,1.092,.565,.532, .016, .037],
    [1.267,1.613,.971,.836, .002,-.028]
  ]
  // q is distance back from the pad tip. The nail bed and the plate
  // use one border. The pulp can curve away under the unsupported edge
  // while the plate carries on at the slope of the bed.
  function fingertip(index,tipBone,axis){
    const thumb=index===4
    const [width,len,radius,half,roll,bias]=nailPattern[index]
    const root=axis(.75),end=axis(1),along=unit(sub(end,root))
    const rate=4*hypot(...sub(end,root))
    const az=(thumb?.051:.25)+roll
    const across=unit(cross([sin(TAU*az),0,cos(TAU*az)],along))
    const out=unit(cross(along,across))
    const point=(q,x,z)=>{
      const p=add(sub(end,mul(along,q)),add(mul(across,x),mul(out,z)))
      p[0]*=s
      return p
    }
    const a=width*.5
    // The proximal fold is steeper on one side, particularly on the
    // thumb. Carry that turn into the skin as well as the plate.
    const rake=[.053,-.013,-.066,-.073,.09][index]
    const bow=[.332,.39,.354,.41,.315][index]
    const start=x=>len-.021-a*(bow*x*x+.172*x**6+rake*x*(1-.64*x*x))
    const stop=x=>-.021+a*(.462*x*x+.34*x**6+bias*x)
    const span=h=>a*(.951+.068*sin(PI*h)-.126*h*h)
    const height=(q,x)=>{
      const h=clamp((len-q-.021)/len)
      const arch=radius-sqrt(max(.0001,radius*radius-x*x))
      return half*(.766-.215*h+.352*h*(1-h))-arch
    }
    const surface=(u,t,prev)=>{
      const qRest=rate*(1-t),phi=TAU*(u-az)
      // Distribute the samples around the small lateral nail folds,
      // and curve the rows along the proximal fold at the cuticle.
      const angle=atan2(sin(phi),cos(phi))
      const theta=angle+.143*sin(3.56*angle)*smooth(.013,.52,cos(phi))*smooth(.71,.819,t)
      const c=cos(theta),w=sin(theta)
      const arc=clamp(abs(w)*half/(.983*a))*Math.sign(w)
      const rootBias=(start(arc)-len+.021)*smooth(.05,.5,c)
      const q=qRest+rootBias*G(qRest-len+.021,.471)*smooth(.02,.41,qRest)
      const cap=sqrt(max(0,1-max(0,1-q/(1.08*half))**2))
      const h=clamp((len-q-.021)/len)
      const x=half*cap*w*(1.+.072*G(q-len-.369,.364)-.024*G(q-len,.31))
      const slide=bias*half*h
      let z=half*cap*c*(c>=0?.819:.983+.117*G(q-.611,.424))-.079*half*h
      let margin=.321
      if(c>0){
        const b=(x-slide)/span(h)
        const slope=.73+1.7*abs(b)**6
        const along=(q-start(b))/max(1,slope)
        const side=(abs(b)-1)*a
        const fold=.5*(along+side+hypot(along-side,.034))
        const rim=.028*G(fold-.059,.061)-.044*smooth(.038,-.051,fold)
        const coverage=smooth(.171,.016,fold)*smooth(.062,.253,q)*smooth(.066,.396,c)
        z=mix(z,height(q,x-slide)+rim,coverage)
        // The nearest integer in the shader channel identifies the digit.
        margin=mix(.321,min(.321,max(-.41,fold,stop(b)-q)),smooth(.098,.349,c))
      }
      const dst=point(q,x,z)
      const blend=smooth(thumb?.654:.715,thumb?.772:.813,t)
      return [...prev.map((v,k)=>mix(v,dst[k],blend)),mix(.321,margin,blend)]
    }
    function plate(){
      // A closed transverse section, with a thin return around the free
      // edge. Keep it rigid while the pad deforms at the distal crease.
      anchor(tipBone)
      // Match every vertex across the rolled edge. A coarser return
      // leaves slivers of daylight where the curved tip turns back.
      const widthSteps=32,rows=19,returnStart=widthSteps+2,around=2*returnStart
      grid(around,rows+3,(u,v)=>{
        const i=Math.round(around*u),j=Math.round((rows+3)*v)
        const facing=i<=widthSteps
        const layer=facing?1:i===returnStart-1||i===around-1?0:-1
        const x=clamp((facing?i:around-2-i)/widthSteps)*2-1
        const k=min(j/rows,1),t=k-.037*sin(TAU*k),turn=max(0,(j-rows)/3)*PI*.5
        const q=mix(start(x),stop(x),t)-.016*sin(turn)
        const h=clamp((len-q-.021)/len)
        const b=x*span(h)+Math.sign(x)*.013*(1-abs(layer))
        const seal=.037*G(t,.106)+.021*abs(x)**12
        const z=height(q,b)-seal-.018*(1-layer*cos(turn))
        return [...point(q,b+bias*half*h,z),.5+.5*x,t,(index+1)*layer]
      },[.89,.55,.534],25,true,-s)
      // Positions coincide on this row. Blend the two limiting
      // normals so light moves smoothly around the lip of the plate.
      const last=n-around-1
      for(let i=0;i<=widthSteps;i++){
        const a=16*(last+i)+4,b=16*(last+around-2-i)+4
        const normal=unit([V[a]+V[b],V[a+1]+V[b+1],V[a+2]+V[b+2]])
        V.set(normal,a);V.set(normal,b)
        if(!i)V.set(normal,16*(n-1)+4)
      }
    }
    return {surface,plate}
  }
  // Ramp the curvature at both ends of each phalanx. The nearly
  // constant turning rate keeps the compressed side from turning
  // through itself when a finger closes all the way into the palm.
  const phalanx=(t,lo,hi)=>{
    const v=clamp((t-lo)/(hi-lo)),r=0.176,u=min(v,1-v)
    const turn=(u<r?.5*u*u/r:u-.5*r)/(1-r)
    return v>.5?1-turn:turn
  }
  for(let i=0;i<4;i++){
    const y=72.93-[.12,0,-.37,-1.1][i],z=5.59-i*1.96,l=[7.78,8.32,7.67,6.19][i],w=[.87,.903,.839,.761][i]
    const key=b+3+i*3
    const line=t=>[23-.511*t-2.069*t*t+.077*G(t-.927,.109),y-l*t,
      z+(1.5-i)*(.147*sin(2.41*t)+.053*t)]
    const tip=!eva&&fingertip(i,key+2,line)
    const finger=(u,t,d=0)=>{
      const a=TAU*u,f=cos(a),r=sin(a)
      if(t<.216)anchor(key,b+2,1-smooth(-.052,.147,t))
      else if(t<.629)anchor(key,key+1,phalanx(t,.247,.615))
      else anchor(key+1,key+2,phalanx(t,.631,eva?.848:.816))
      const [x,h,axis]=line(t)
      const palm=max(0,-r),back=max(0,r)
      const hinge0=t-.447-.014*f,hinge1=t-.739+.011*f
      const fold=.059*G(t-.419+.014*f,.011)+.032*G(t-.759-.009*f,.01)
      if(eva){
        const cap=sqrt(max(.00001,1-(max(0,t-.902)/.098)**2))
        const crease=.16*(.061*G(hinge0,.014)+.051*G(hinge1,.013))
        const knuckle=.07*G(t-.436,.065)+.062*G(t-.734,.043)
        const pad=.099*G(t-.877,.095)+.074*G(t-.57,.108)
        const side=1-.202*t+knuckle-.039*G(t-.672,.098)-crease
        const trunk=pad*palm-fold*palm*.09-.135*G(t-.883,.087)*back
        const n=w*cap*(side+trunk)
        const breadth=w*cap*(side-.063*G(t-.89,.084))
        return [s*(x+(n+d)*sgnpow(r,.937)),h,axis+(breadth+.944*d-.035*G(t,.109))*f]
      }
      // The condyles project at the sides. A tendon runs over the
      // hinge, a pair of pads and short, oblique folds sit underneath.
      const size=1-[.026,.039,.034,.081][i]*smooth(.204,.45,t)
      const proximal=G(hinge0+.011,.078),distal=G(hinge1+.012,.056)
      const valley=.061*G(hinge0-.007*f*f,.011)+.042*G(hinge1+.007*f*f,.01)
      const crease=(valley+fold)*palm*palm
      const round=1-.286*t+.065*proximal+.049*distal
      const side=round+.021*proximal+.024*distal-.023*G(t-.64,.113)
      const pad=.109*G(t-.578,.109)+.078*G(t-.322,.094)
      const sinew=.024*G(f-.079,.386)*G(t-.527,.224)
      const depth=round+pad*palm+back*(sinew-.019*G(t-.514,.074))-crease
      const drift=.038*(1.1-i)*G(t-.469,.147)*smooth(.235,.422,t)
      const p=[s*(x+(w*size*depth+d)*sgnpow(r,.963)),h,
        axis+drift+(w*size*side+.944*d-.035*G(t,.109))*f]
      return t>.715?tip.surface(u,t,p):p
    }
    if(eva){eva.finger(s,i,finger);continue}
    grid(52,106,(u,v)=>{
      const t=capTime(.134+.866*v+.045*sin(PI*v),.9)
      const [x,h,z,d=.321]=finger(u,t)
      return [x,h,z,u,t,i+1+d]
    },[.844,.603,.488],2,true,-s,'end')
    // The finger stays stretch on the sides and turn back into the
    // glove. A rolled facing travels around the compound cut, leaving
    // more skin free on the palm side when the knuckle closes.
    const hem=u=>{
      const a=TAU*u
      return .237+.026*sin(a)-.012*cos(a)-.013*cos(2*a)+[.011,0,.005,-.007][i]
    }
    const stitches=[19,20,18,17][i]
    const sleeve=(u,t)=>{
      const end=hem(u),v=mix(-.033,end,t),gap=(end-v)*l
      const land=sin(TAU*u)
      const bias=.072*cos(TAU*u)+i*.037
      const welt=.034*G(gap-.096,.087)-.017*G(gap-.232,.065)
      const piping=.024*G(abs(land)-.464,.117)*smooth(.22,.56,gap)
      const ease=(.023*G(gap-.59-bias,.174)-.027*G(gap-.931+bias,.148))*land
      // Continue the dorsal face under its knuckle guard. Blend out
      // of the palm frame on the same interval as the leather bends.
      const face=smooth(.018,.752,land)
      const depth=smooth(.823,0.,t)*face
      const edge=.076+welt+piping+ease+.014*sin(t*PI)
      const root=finger(u,-.033,.076)
      const step=cos(TAU*u)
      const seat=guard((i+.5-.455*step)/4.,.411-.085*step*step,-.083)
      const p=finger(u,v,edge)
      if(depth>0){
        const arc=.196*face*sin(PI*clamp(t/.823))**1.34
        p[0]+=depth*(seat[0]-root[0])+s*arc
        p[1]+=depth*(seat[1]-root[1])
        p[2]+=depth*(seat[2]-root[2])
        anchor(key,b+2,max(depth,1-smooth(-.052,.147,v)))
      }
      return [...p,gap,u*.307*stitches,3.817]
    }
    grid(44,24,sleeve,[.103,.12,.134],mould,true,-s)
    grid(44,6,(u,t)=>{
      const p=sleeve(u,1)
      const stem=finger(u,hem(u),-.029)
      const k=.5-.5*cos(t*PI)
      const a=[0,1,2].map(j=>mix(p[j],stem[j],k))
      a[1]-=.062*sin(PI*t)
      return a
    },soft,mould,true,-s)
    tip.plate()
  }
  const thumbLine=t=>[22.78-2.72*t+.317*sin(PI*t),78.46-7.813*t,4.85+2.78*t+.42*sin(PI*t)]
  const thumbTip=!eva&&fingertip(4,b+16,thumbLine)
  const digit=(u,t,d=0)=>{
    let a=TAU*u,r=sin(a),f=cos(a)
    const cap=sqrt(max(.00001,1-(max(0,t-.873)/.127)**2))
    const [x,h,z]=thumbLine(t)
    if(t<.48)anchor(b+15,b+2,1-smooth(-.09,.26,t))
    else anchor(b+15,b+16,smooth(.495,.737,t))
    const old=1.27-.487*t+.108*G(t-.631,.083)-.044*G(t-.714,.019)+.048*G(t-.834,.088)
    const pad=max(0,-cos(a-.317))
    const crease=G(t-.691+.011*f,.009)+.66*G(t-.722-.006*r,.012)
    const width=eva?cap*old:mix(old,1.231-.493*t+.068*G(t-.662,.073)
       +pad*(.07*G(t-.782,.096)-.061*crease),smooth(.47,.616,t))
    const p=[s*(x+(width+d)*r),h+(.188*f-.143*r)*cap,z+(width*.984+d)*f]
    return !eva&&t>.654?thumbTip.surface(u,t,p):p
  }
  // Folded thenar panel, running from inside the palm to the
  // angled binding around the base of the thumb. Every section is
  // a tilted oval. The top edge takes a longer path over the joint.
  const saddle=(u,t,d=0)=>{
    const a=TAU*u,r=sin(a),f=cos(a)
    const life=sin(PI*t),width=eva?.219:.149
    const sleeve=digit(u,.464,width-.093+d)
    const base=eva?.219:0.
    const seat=[s*(22.928+(1.088+base+d)*r+.111*f),77.44+.773*f-.173*r,3.497+(1.883+base+d)*f+.279*r]
    const palm=max(-r,0)
    const arch=life*((eva?.385:.247)+.103*palm-.119*f+.081*(1.-t))
    anchor(b+15,b+2,1.-t)
    return [mix(seat[0],sleeve[0],t)+s*(r*arch-.137*life),
      mix(seat[1],sleeve[1],t)+life*(.063+.387*f-.079*r),
      mix(seat[2],sleeve[2],t)+life*((eva?.566:.416)+.175*f+.12*r)]
  }
  grid(72,39,(u,t)=>[...saddle(u,t),9.17*u,3.9*t,-5],eva?[.133,.171,.191]:leather,mould,true,-s)
  if(eva){eva.finger(s,4,digit);continue}
  grid(52,77,(u,v)=>{
    const t=capTime(.411+.589*v,.899)
    const [x,h,z,d=.321]=digit(u,t)
    return [x,h,z,u,t,-5-d]
  },[.848,.601,.483],2,true,-s,'end')
  // Turn the root of the cover into the palm. Carry its lip around
  // the full tilted opening even as the thumb opposes the fingers.
  grid(36,13,(u,t)=>{
    const p=digit(u,-.153*(1-t),.287-.851*smooth(.994,.037,t))
    p[2]-=.429*(1-t)**2
    return p
  },leather,mould,true,-s)
  grid(36,39,(u,t)=>[...digit(u,.529*t,.145+.142*(1-t)**2),t*4.21,u*(.307*28),4.21],leather,mould,true,-s)
  grid(36,6,(u,t)=>digit(u,.529+.009*sin(PI*t),.16-.221*t),edge,mesh,true,-s)
  seam(u=>digit(u,.508,.149),.022,soft,mould,40)
  thumbTip.plate()
 }
 if(eva){eva.equipment();anchor(0);return}
 // The liner, vamp, waist, quarters and shaft are a single loft.
 // Around each ring u=0 is the toe and u=.5 the back of the heel.
 // Sweep its perimeter between a curved insole and the leg, letting
 // the medial ball lead the lateral one. Y is measured from the floor.
 const toeZ=13.08,rearZ=-6.49,run=(toeZ-rearZ)*.5,mid=(toeZ+rearZ)*.5
 const insole=contour([[-6.62,9.174],[-4.91,9.351],[-3.08,9.229],
   [-1.08,8.703],[.816,7.479],[2.68,5.098],[4.81,2.337],[6.81,.982],
   [8.48,.646],[9.31,.597],[10.31,.639],[11.73,.852],[12.54,1.127],[13.24,1.427]])
 const last=contour([[-1,4.83],[-.929,5.16],[-.833,5.01],[-.611,4.314],
  [-.413,3.582],[-.093,3.242],[.117,3.314],[.282,3.664],[.47,4.377],
  [.624,4.641],[.794,4.471],[.929,3.947],[1.,3.393]])
 // Dorsal and rear profile points (z,y), half width and the lateral
 // offset of the quarter. Progress from the welt to the topline.
 const upper=contour([
  [0,13.08,1.374,-6.49,9.184,3.211,.0],
  [.041,13.017,2.039,-6.59,9.861,3.364,.029],
  [.087,12.641,2.747,-6.665,10.294,3.402,.053],
  [.143,11.587,3.317,-6.574,11.107,3.521,.076],
  [.217,9.924,4.229,-6.245,11.851,3.466,.115],
  [.299,8.033,5.303,-5.814,12.42,3.31,.102],
  [.402,5.976,7.063,-5.336,12.989,3.115,.052],
  [.502,3.89,8.889,-5.041,13.395,2.971,-.004],
  [.611,2.749,10.512,-4.832,13.78,2.825,-.036],
  [.725,2.077,12.104,-4.686,14.108,2.72,-.061],
  [.867,1.883,13.672,-4.561,14.412,2.666,-.075],
  [1,1.903,14.89,-4.491,14.66,2.646,-.087]])
 const ball=c=>-.78*smooth(-.1,.996,c)+.118*G(c-.328,.26)-.219*smooth(.61,1.,c)
 const lift=(z,y,yMax)=>{let h=insole(z)[0];return (y-h)/(yMax-h)}
 for(const s of [-1,1]){
   const sh=s<0?52:53,foot=sh+9
   const boot=(u,t,d=0)=>{
     const theta=TAU*u,c=cos(theta),r=sin(theta)
     const [zf,yf,zb,yb,w,shift]=upper(t)
     const reach=lift(zf,yf,14.89),back=lift(zb,yb,14.66)
     const arc=.5*(1+c)
     const travel=arc*arc*(3-2*arc)
     const taper=1-smooth(.04,.57,t)
     // The front of the shaft laps over both shin tapes and the
     // raised wire on the instep. Leave room for the turned edge.
     let z=mix(zb,zf,arc)-.294*(1-c*c)*G(t-.322,.18)
           +.324*max(0,c)**1.64*smooth(.734,.977,t)
     const bed=insole(z)[0]
     const over=mix(back,reach,travel)
     let h=mix(bed,mix(14.66,14.89,arc),over)+.236*r*r*smooth(.67,1.,t)+.402*smooth(.46,1.,t)*(1.-arc)
     const lower=smooth(9.82,5.,h)
     const toeShape=last(c)[0]-3.242
     let width=w+toeShape*taper
     const tongue=G(t-.418,.21)*smooth(.211,1.,c)
     width-=.157*tongue+.181*G(h-7.62,3.25)*max(0,-r)
     // Roll the instep over the first toe joint. The inside wall
     // stays fuller, the little-toe side falls away sooner.
     const box=smooth(.01,.14,t)*(1-smooth(.235,.473,t))*smooth(.24,.857,c)
     h+=box*(.168*c*c-.631*r*r-.138*r)
     width-=.261*box
     let x=12.5+shift+ball(c)*taper+width*r
     const ankle=G(h-13.25,.982)
     const ankleBone=.147*G(z+1.312,1.13)*G(h-12.42+.46*r,1.334)*r*r
     const pull=ankle*(.039*sin(h*4.58+r*1.15+.64*s)+.013*sin(h*9.41+r*3.96))*(1.-.68*r*r)
     const rim=.068*G(t-.973,.033)+.028*G(t-.933,.021)
     const pleat=(.053*sin(4.49*h+1.866*r)+.017*sin(8.31*h+1.59*r))*G(h-11.522,2.064)*max(0,c)**3
     const pad=d+rim+pull+ankleBone+pleat
     x+=r*pad
     z+=c*pad*(1-.58*lower*smooth(.06,.211,t))
     h+=smooth(.96,.28,abs(r))*smooth(.006,.176,t)*lower*d
     anchor(foot,sh,smooth(8.571,16.73,h))
     const squeeze=smooth(8.17,14.63,h)
     x-=r*0.0550*squeeze
     return [s*x,h,z,(u+.5)*33,t*25,33]
   }
   grid(128,107,(u,t)=>boot(u,t),leather,mould,true,s)
   // Return the top edge inwards. The flexible cuff meets the shin.
   grid(120,7,(u,t)=>boot(u,1-.044*t,-.531*t),edge,mould,true,s)
   const counter=(u,t,d=0)=>{
     const reach=.126+.034*t+.026*sin(PI*t)
     return boot(mix(reach,1.-reach,u),.021+.912*t+.028*sin(u*PI)*t,d+.063)
   }
   boundPanel(counter,petrol,glaze,78,79,.062,19.17,13.1)
   for(const u of [0,1]){
     seam(t=>counter(u,t,.049),.087,coal,mould,100)
     seam(t=>counter(u<.5?.012:.988,t,.069),.031,champagne,metal,101)
   }
   // The collar rolls over the ends of the two counter seams.
   // Stitch the lower edge with a single continuous row of thread.
   grid(120,12,(u,t)=>{
     const rise=.155*smooth(0,.21,t)*smooth(1,.842,t)+.064
     const p=boot(u,.869+.131*t,rise-.173*smooth(.904,1.,t))
     return [...p.slice(0,3),1.24*t,u*(.307*61),3.5]
   },[.042,.065,.078],mould,true,s)
   seam(u=>boot(u,.981,.216),.052,edge,mould,132)
   seam(u=>boot(u,.942,.221),.024,champagne,metal,132)
   seam(t=>boot(.5,.026+.874*t,.137),.073,edge,mould,64)
   for(let j=0;j<5;j++){
     const a=(u,t,d=0)=>boot(.45+.10*u,.173+.062*j+.038*t+.011*sin(PI*u),.143+d)
     boundPanel(a,j===4?pewter:coal,mould,12,5,.014,2.5,.32)
   }
   // The forepart flexes across the ball. A low toe guard and two
   // seams return around the instep, following the same surface.
   // Both long rows of the gusset start under the cap binding
   // and end inside the cuff. Follow the same pattern coordinates
   // for the transverse accordion folds and the stitched edges.
   const capRise=x=>.172-.068*x*x-.018*x**4-.011*x
   const toe=(u,t,d=0)=>{
     const x=(u-.5)*2
     return boot(x*(.127-.004*t),.011+t*capRise(x),.053+d)
   }
   boundPanel(toe,[.039,.102,.113],mould,48,32,.046,10.1,3.52)
   seam(t=>toe(t,.986,.057),.045,edge,mould,61)
   seam(t=>toe(t,.922,.062),.023,pewter,metal,61)
   const gusset=(u,t,d=0)=>{
     const side=2*u-1
     const crown=.109-.047*t+.017*sin(PI*t)
     const leading=.011+.961*capRise(side*.109/.123)
     const v=mix(leading,.917,t)
     return boot(side*crown,v,d+.057)
   }
   grid(54,90,(u,t)=>{
     const shape=sin(PI*u)*sin(PI*t)
     const [x,y,z]=gusset(u,t,.029*max(0,shape)**.32)
     return [x,y,z,u*5.96,t*21.11,5.96]
   },[.066,.086,.099],mesh,false,s)
   for(const side of [0,1]){
     seam(t=>gusset(side,t,.028),.057,edge,mould,106)
     seam(t=>gusset(side?.975:.025,t,.034),.024,coal,mould,106)
   }
   for(let j=0;j<4;j++){
     const fold=(u,t,d=0)=>{
       const a=.315+.067*j+.022*(2*u-1)**2
       const wave=.054*(t-.5)*sin(.19+PI*.879*u)**.24
       return gusset(u,a+wave,.006+d)
     }
     strip(fold,j?[.077,.103,.116]:soft,mould,48,12,.102)
     seam(u=>fold(u,.732,.088*sin(PI*u)**.4),u=>.016+.028*sin(PI*u),j===0?pewter:coal,mould,54)
   }
   const fin=(u,t,d=0)=>{
     const a=.193+.221*t+.018*u*sin(PI*t)
     return boot(a,.667-.474*t+.106*sin(PI*t)+u*(.039+.133*sin(PI*t)),.163+d)
   }
   boundPanel(fin,pearl,ceramic,12,56,.059,1.35,7.46)
   for(const u of [0,1])seam(t=>fin(u,t,.045),.041,u?pewter:coal,metal,56)
   seam(t=>fin(.632,.043+.91*t,.071),.025,oxide,metal,55)
   for(let j=0;j<4;j++)seam(t=>boot(.201+.017*j+.041*t,.721+.009*j+.102*t,
     .088+.04*sin(PI*t)),t=>.012+.037*sin(PI*t)**.42,j===0?oxide:edge,mould,21)
   // Lay out the detent in an actual side plane, then project each
   // sample back to the curved quarter. A circle drawn in pattern UV
   // would stretch diagonally as it passed over the ankle.
   const hub=boot(.289,.583)
   function marker(u,t,d=0){
     const a=u*TAU
     const z=hub[2]+1.017*t*cos(a)
     // Place the disk in finished centimetres, then invert the rise
     // of the shin pattern so it stays circular on the tapered shaft.
     const aim=ankleFit(fitHeight(hub[1]))+1.017*t*sin(a)
     let h=hub[1]+1.017*t*sin(a)
     for(let i=0;i<3;i++){
       const g=ankleFit(fitHeight(h)),dy=ankleFit(fitHeight(h+.001))-g
       h+=.001*(aim-g)/dy
     }
     let q=.289,r=.583
     for(let i=0;i<4;i++){
       const p=boot(q,r),x=sub(boot(q+.0002,r),p),y=sub(boot(q,r+.0002),p)
       const dz=z-p[2],dy=h-p[1],gain=.0002/(x[2]*y[1]-x[1]*y[2])
       q+=gain*(y[1]*dz-y[2]*dy);r+=gain*(x[2]*dy-x[1]*dz)
     }
     const p=boot(q,r)
     return [p[0]+s*d,h,z]
   }
   for(const [a,b,delta,paint,mat] of [[.79,1.,.286,edge,mould],[.677,.809,.325,pewter,metal],[.378,.698,.341,coal,mould],[.22,.397,.379,oxide,metal],[.008,.247,.386,screen,7]]){
     grid(52,6,(u,t)=>marker(u,mix(a,b,t),delta+.021*sin(PI*t)),paint,mat,true,s)
   }
   grid(52,5,(u,t)=>marker(u,1.-.009*t,.289-.269*t),edge,mould,true,s)
   seam(t=>marker(t,.999,.267),.071,coal,mould,56)
   seam(t=>marker(t,.69,.339),.025,champagne,metal,52)
   for(let j=0;j<4;j++)seam(t=>marker(.26*j+.081+t*.021,.882,.332),.028,pewter,metal,7)
   // The curved substrate is closed above and below the turned welt.
   // A shallow rocker ahead of the ball determines where the foot rolls.
   anchor(foot)
   const bed=(u,v,level=0,extra=0)=>{
     const r=sin(u*TAU),c=cos(u*TAU)
     const z=mid+c*(run*v+extra),x=v*ball(c)+r*((last(c)[0]+.043)*v+extra)
     return [s*(12.5+x),insole(z)[0]+level,z]
   }
   for(const sign of [-1,1]){
     grid(128,sign<0?23:12,(u,t)=>bed(u,1.-t,sign<0?-.526+.058*t:.082-.027*t),edge,mould,true,s*sign,'end')
   }
   stations[0].push({key:6,side:s,start:n+129*7,count:129})
   grid(128,14,(u,t)=>bed(u,1.,-.526+.608*t,.054*sin(t*PI)),coal,mould,true,s)
   for(const [height,radius,paint] of [[-.064,.087,pewter],[-.408,.048,oxide]])
      seam(u=>bed(u,1.,height,.046),radius,paint,metal,148)
   for(let j=0;j<12;j++){
     const z=6.08+.577*j,c=(z-mid)/run,w=last(c)[0]*sqrt(1-c*c)
     const contact=(u,t)=>{
       let x=w*(t-.5)*1.58
       const y=z+.443*u+.21*abs(x)*.25-.12
       return [s*(12.5+ball(c)+x),insole(y)[0]-.595+.069*abs(2*u-1)**2+.046*(x/w)**4,y]
     }
     grid(5,32,contact,edge,mould,false,-s)
   }
   // Composite heel, broad at the seat, raked counter and metal lift.
   const stem=contour([[.02,.574,.584,-4.16],[.291,.585,.593,-4.15],
     [1.04,.544,.57,-4.13],[4.711,.594,.821,-4.04],[6.63,.894,1.299,-3.94],
     [7.563,1.413,1.88,-3.822],[8.291,2.319,2.466,-3.719],[8.936,2.671,2.74,-3.616]])
   const stiletto=(u,y,d=0)=>{
     const [rx,rz,zc]=stem(y)
     return [s*(12.5+(rx+d)*sgnpow(sin(TAU*u),.757)),y,zc+(rz+d)*sgnpow(cos(TAU*u),.781)]
   }
   grid(48,66,(u,t)=>stiletto(u,.02+8.913*t),soft,glaze,true,s)
   for(const [v,c] of [[.687,champagne],[7.928,pewter],[8.036,edge]])seam(u=>stiletto(u,v,.024),.056,c,metal,51)
   const heelCap=(u,t,d=0)=>stiletto(.12+.75*u,1.07+6.67*t,.039+d)
   grid(22,37,(u,t)=>heelCap(u,t,.038*sin(PI*t)*sin(PI*u)),petrol,glaze,false,s)
   for(const a of [.149,.851])seam(t=>heelCap(a,t,.057),.036,coal,mould,44)
   ell([s*12.5,.19,-4.16],[.594,.18,.61],edge,mould,38,12,.57)
 }
 // The spine of the suit follows the same back surface as the two
 // shoulder pieces. Invert the angular pattern at the attachment
 // point so the hardware seats on the fabric when the chest narrows.
 const spine=(x,y,d)=>{
   const val=Math.asin(clamp(abs(x)/trunk(y)[0]))
   let a=val
   for(let j=0;j<3;j++)a-=(a-.194*sin(2*a)-val)/(1.-.388*cos(2*a))
   const point=surface(x>=0?1:-1,1-a/PI,y,0)
   return [x,point[1],point[2]-d]
 }
 const strapY=t=>103.68+39.84*t
 // A continuous spacer mesh with folded edges makes a dark recess
 // behind the small brushed latches. The lids overlap the binding
 // with their rounded ends seated behind the rails.
 strip((u,t,d)=>spine((u-.5)*1.959,strapY(t),.083+d),edge,mesh,20,167,.049)
 for(let side of [-1,1]){
   seam(t=>spine(side*.889,strapY(t),.19),.145,leather,mould,131,8)
   seam(t=>spine(side*.813,strapY(t),.319),.035,pewter,metal,127)
   seam(t=>spine(side*.682,strapY(t),.241),.036,soft,glaze,128)
 }
 // Crimp the two rail ends below the collar. The backing follows
 // the nape and the brushed lip turns over the cut ends of the cord.
 const keeperCap=(x,y,d)=>spine(-x,143.285+y-.042*x*x,d-.053*x*x)
 hardwarePlate(keeperCap,[0,0,1.17,.386,.151],.027,.352,.094,edge,mould,null,40)
 hardwarePlate(keeperCap,[0,0,1.112,.345,.127],.239,.43,.047,[.194,.266,.312],metal,
    [0,0,.978,.211,.075],40)
 hardwarePlate(keeperCap,[0,0,.46,.062,.054],.341,.388,.017,champagne,metal,null,24)
 for(const side of [-1,1]){
   const x=side*.779
   hardwarePlate(keeperCap,[x,0,.109,.109,.108],.34,.392,.016,coal,metal,null,24)
   hardwarePlate(keeperCap,[x,0,.043,.043,.042],.378,.409,.013,edge,mould,null,16)
 }
 for(let j=0;j<23;j++){
   const h=105.52+1.598*j
   if(abs(h-126.4)<2.453)continue
   const band=(u,t,d=0)=>{
     const q=2*u-1,f=2*t-1
     const x=q*(.896-.116*abs(f)**3)
     const y=h+.196*(1.-q*q)+.382*f
     const height=.315+.079*(1.-q*q)+.043*(1.-f*f)-.106*abs(q)**4-.125*abs(f)**6
     return spine(x,y,height+d)
   }
   strip(band,soft,mould,20,10,.035)
   const stud=(u,t,d)=>band(.116+.768*u,.235+.53*t,.052+d-.046*(2*u-1)**6)
   strip(stud,j%5===2?pewter:petrol,j%5===2?metal:glaze,16,6,.031)
   seam(u=>band(.238+.524*u,.517,.159),.031,j%5===2?edge:pewter,metal,19,8)
 }
 // Connection hardware. The zip and lumbar track follow every shift
 // in the underlying fabric. Their teeth and fittings catch light separately.
 const track=(rear,y,d=0,x=0)=>{
   let p=surface(1,rear?1:0,y,d)
   return [x,p[1],p[2]]
 }
 for(let s of [-1,1]){
   // Bound placket sewn to a narrow twill backing. The outer line
   // is a lock stitch on the pattern. The inner fold is rolled over
   // a cord into which the metal teeth are crimped.
   const tape=(y,x,d)=>{
     const p=track(false,y,d,1),q=p.slice()
     fitPilot(q,0)
     p[0]=s*x/q[0]
     return p
   }
   boundPanel((u,t,d)=>{
     const y=100.13+44.09*t
     const width=.874-.312*smooth(139.,144.22,y)
     // Allow the free selvage to ride over the convex sternum.
     // Anchor the teeth and the folded cord at the original depth.
     const fold=.077*smooth(.51,.879,u)*smooth(101.,105.,y)*smooth(144.,139.,y)
     return tape(y,.103+u*width,.028+d+.042*G(u-.38,.138)+fold)
   },[.085,.122,.147],knit,14,185,.055,.874,39.19)
   seam(t=>tape(100.09+44.14*t,.424,.099),.119,edge,mould,137,8)
   seam(t=>tape(100.09+44.14*t,.509,.224-.127*(2*t-1)**74),.032,champagne,metal,137,6)
   // Bias relief from the belt into the adductor. Leave a break
   // between the foil and the second line of stitching at each end.
   const sling=(u,t,d=0)=>{
     const v=t*.624
     const a=.386*v
     const height=93.7+7.92*v-1.47*sin(v*PI)+1.57*u-.963*v*G(v,.041)
     return surface(s,a,height,mix(.094+d,.019,smooth(.874,1.,t)))
   }
   boundPanel(sling,[.079,.133,.175],mould,12,93,.067,1.46,19.32)
   seam(t=>sling(.11,t,.072),.061,edge,mould,94)
   seam(t=>sling(.366,.841*t,.079-.097*smooth(.933,1.,t)),.038,champagne,metal,54)
   // A short dart follows the inner thigh. Its other end grows out of
   // a lapped seam in the laminate above the knee.
   const thighStay=(u,t,d=0)=>{
     const a=.133+.128*smooth(0.,.653,t)-.137*smooth(.63,1.,t)
     const width=.013+.041*G(t-.41,.336)
     const y=48.91+46.39*t+.739*u
     return surface(s,a+width*(u-.5),y,.059+d)
   }
   boundPanel(thighStay,edge,mould,11,112,.052,2.24,42.6)
   for(let u of [.13,.95])seam(t=>thighStay(u,t,.043),u>.5?.053:.026,u>.5?coal:pewter,metal,128)
   for(let j=0;j<4;j++)seam(t=>thighStay(.22+t*.57,.118+.012*j+.009*t,.071),.074,j===2?oxide:coal,metal,10)
   // A single elastic yoke joins the two belt paths. Both hems run
   // underneath the webbing, even when the waist shortens. A bonded
   // stay divides the long middle span and rolls into its binding.
   const lumbar=(u,t,d=0)=>{
     const a=1.-t*.628
     const y=mix(harnessAt(a)+.942,waistAt(a)+.61,u)
     const fade=smooth(.004,.346,u)*smooth(.991,.711,u)*smooth(1.,.901,t)
     return surface(s,a,y,.057+fade*(.041+d))
   }
   boundPanel(lumbar,[.051,.109,.131],mesh,15,151,.055,3.38,31.26)
   const lumbarStay=(u,t,d=0)=>{
     const roll=smooth(0.,.136,t)*smooth(1.,.768,t)
     const a=t*.698
     const width=.28+.721*roll
     const slope=.487+.143*sin(PI*t)
     return lumbar(slope+width*(u-.5)*.354,a,d+.089)
   }
   boundPanel(lumbarStay,[.04,.22,.232],glaze,6,114,.021,.993,24.)
   seam(t=>lumbarStay(.041,t,.022),t=>.017+.035*sin(t*PI),edge,mould,111)
   seam(t=>lumbarStay(.941,t,.024),t=>.011+.027*sin(t*PI),pewter,metal,101)
   // Pressed ribs keep the side bridge taut at the high hip.
   for(let j=0;j<7;j++){
     const v=.698+.0267*j
     seam(t=>lumbar(.308+.486*t,v+.023*t,.058-.091*(2*t-1)**6),
       t=>.009+.039*sin(PI*t)**.39,j===0?oxide:leather,mould,17)
   }
   // Narrow harness webbing follows the side seam. Nothing crosses the
   // front of the thigh or the crease behind the knee.
   const bias=(u,t,d=0)=>{
     const a=.341+.659*t
     const y=harnessAt(a)+1.438*u
     return surface(s,a,y,mix(.021,.189+d,smooth(.022,.043,t)))
   }
   boundPanel(bias,edge,mould,10,118,.102,1.37,31.)
   seam(t=>bias(.176,.061+.939*t,.089-.109*smooth(.024,0.,t)),.061,champagne,metal,122)
   const gusset=(u,t,d=0)=>{
     const y=61.57+42.68*t-1.72*u
     const axis=.487+.028*sin(t*PI)+.062*smooth(.22,1,t)
     return surface(s,axis+(u-.5)*(.016+.082*sin(PI*t)**1.28),y,.156+d)
   }
   boundPanel(gusset,[.054,.115,.154],mould,21,103,.132,4.51,43.28)
   for(let u of [0,1])seam(t=>gusset(u,t,.093),.051,coal,metal,112)
   seam(t=>gusset(.362,.255+.731*t,.15),.041,pewter,metal,95)
   for(let j=0;j<5;j++)seam(t=>gusset(.448+t*.471,.674+j*.018-.013*t,.186),.065,j===4?oxide:coal,mould,15)
   // A flexible serialized patch carries a fine anodised surround.
   // Roll the substrate down to the welt where it crosses the long seam.
   const patch=(u,t,d=0)=>{
     const x=2*u-1,v=2*t-1
     const a=.526+.073*x*(1.-.047*v**6)-.011*v
     const h=71.35+1.229*v*(1.-.167*x**10)+.398*x
     return surface(s,a,h,d)
   }
   const backing=(u,t,d=0)=>{
     const rim=(2*u-1)**8
     return patch(u,t,.275-.121*rim+.041*sin(PI*u)+d)
   }
   boundPanel(backing,leather,mould,44,18,.068,7.01,2.56)
   const plate=(u,t,d=0)=>{
     const x=u*2-1,y=t*2-1
     const r=max(abs(x)**8,abs(y)**3)
     return patch(.042+.916*u,.078+.844*t,.419-.111*r+d)
   }
   grid(48,24,(u,t)=>plate(u,t),pewter,metal,false,s)
   const bezel=(u,t,d=0)=>plate(.017+.966*u,.046+.908*t,.036+d)
   grid(49,26,(u,t)=>bezel(u,t),edge,mould,false,s)
   for(let v of [0,1]){
     seam(u=>plate(.051+.898*u,.037+v*.924,.017),.025,v?champagne:coal,metal,47)
   }
   if(s>0){
     grid(48,15,(u,t)=>{
       const p=bezel(.083+.834*u,.893-.786*t,.023)
       return [...p.slice(0,3),(16+989*u)/2048,(1334+251*t)/1600]
     },pearl,26,false,-1)
   }else{
     // Return the flight stripe onto the short patch on the opposite leg.
     for(let j=0;j<4;j++){
       const notch=(u,t,d=0)=>bezel(.122+.187*j+.102*u+.112*t,.231+.529*t,.013+d)
       strip(notch,j===3?oxide:j===2?champagne:pewter,metal,11,11,.033)
     }
   }
   for(let u of [.056,.944]){
     const axis=unit(sub(plate(u,.5,.1),plate(u,.5)).slice(0,3))
     const rivet=(v,t)=>{
       const r=t===0||t===1?0:sin(PI*t)**.713
       return plate(u+.021*r*cos(TAU*v),.5+.066*r*sin(TAU*v),.035-.052*sgnpow(cos(PI*t),.7))
     }
     grid(24,11,rivet,pewter,metal,true,s,axis)
     seam(t=>plate(u+.026*(t-.5),.5+.043*(t-.5),.081),.019,edge,mould,7)
   }
 }
 zipper(100.47,143.49,.147,.174,j=>j<5?champagne:[.58,.63,.663])
 // The clasp sits in the frame of the moving strap. A turned rim,
 // rolled gasket and sunken enamel face share a single centre.
 function catchPlate(rear,h,r){
   const hardwareStart=n
   const mount=fasten(rear?h<115?1:2:0,rear,h)
   const at=(x,y,d)=>mount(x*r,y*r,d*r)
   const az=(a,w,d)=>at(w*cos(a),w*sin(a),d)
   const sign=rear?-1:1
   // Outside to inside. V is distance around the cross section of
   // the metal. Each land fades into the plain shoulder of the ring.
   function turn(profile,col,material,bits=0){
     const count=profile.length-1
     grid(bits?bits*6:96,count,(u,t)=>{
       const [rho,d,g=0]=profile[Math.round(t*count)]
       const fluting=g*(.5+.5*cos(TAU*(u*bits-.752*d)))**.69
       return az(TAU*u,rho+fluting,d)
     },col,material,true,sign)
   }
   ell(at(0,0,.097),[r*1.023,r*1.023,r*.143],edge,mould,76,23,.912)
   turn([[.901,.062],[.971,.102],[.994,.136],[.991,.181],[.968,.211],[.896,.231]],coal,mould)
   turn([[.901,.14],[.932,.161],[.94,.181,.014],[.94,.21,.021],[.94,.275,.021],
     [.939,.294,.015],[.938,.302],[.92,.32],[.891,.327],[.869,.327],[.853,.321],[.837,.304],[.831,.263]],pewter,metal,52)
   turn([[.856,.23],[.865,.289],[.855,.319],[.841,.34],[.819,.348],[.722,.348],[.694,.344],[.663,.306]],soft,glaze)
   turn([[.736,.321],[.733,.351],[.715,.371],[.686,.378],[.666,.372],[.648,.339],[.652,.26]],champagne,metal)
   turn([[.667,.258],[.665,.329],[.64,.344],[.604,.346],[.56,.309],[.549,.222]],edge,mould)
   // A full disk closes the aperture behind the convex enamel.
   ell(at(0,0,.28),[r*.651,r*.651,r*.128],petrol,glaze,72,28,.991)
   for(let i=0;i<36;i++){
     const a=TAU*i/36.
     if(i%12===0){
       const hub=az(a,.788,.349)
       ell(hub,[r*.051,r*.051,r*.017],pewter,metal,20,9,.986)
       const cut=a-.81
       seam(t=>at(.788*cos(a)+cos(cut)*.064*(t-.5),.788*sin(a)+sin(cut)*.064*(t-.5),.364),r*.009,edge,mould,6,7)
     }else{
       const mark=i%3===0
       seam(t=>az(a,.757+t*(mark?.064:.035),.349),r*(mark?.009:.007),mark?champagne:pewter,metal,5)
     }
   }
   const face=(x,y,d)=>at(x,y,.28+.128*sqrt(max(0,1.-(x*x+y*y)/(.651*.651)))+d)
   for(let side of [-1,1]){
     // A swept ceramic inlay follows the convex face, including the
     // transverse curvature at the two lower tips.
     const wing=(u,t,d=0)=>{
       return face(side*(.358+.107*u)*t,.301-.59*t+u*(.164*(1.-t)+.029*t),d)
     }
     grid(9,36,(u,t)=>wing(u,t,.004+.025*(sin(PI*u)*sin(PI*t))**.45),pearl,ceramic,false,-side*sign)
   }
   ell(face(0,-.127,.004),[r*.142,r*.142,r*.034],edge,mould,32,14)
   ell(face(0,-.127,.028),[r*.119,r*.119,r*.032],champagne,metal,32,14)
   ell(face(0,-.127,.049),[r*.092,r*.092,r*.043],screen,7,28,16)
   for(let i=hardwareStart;i<n;i++)if(V[16*i+3]===metal)V[16*i+15]=-1.875
 }
 catchPlate(false,99.76,2.128)
 catchPlate(true,102.22,2.72)
 catchPlate(true,126.4,2.07)
 anchor(1)
 // The collar is a closed welt. Return the lining inwards and down
 // through the neck, so looking down on a tilted head exposes no hole.
 // At the back the edge rises under the nape. At the front it dips
 // at the fastener. Its inner return is a thinner, compliant ribbing.
 const welt=[[0,7.64,5.43,143.1],[.18,6.516,5.157,144.07],
  [.34,5.541,4.938,145.04],[.493,4.977,4.78,145.736],
  [.628,4.491,4.536,146.481],[.755,4.19,4.282,147.011],
  [.817,4.063,4.242,147.177],[.863,3.961,4.127,147.241],
  [.92,3.608,3.852,147.191],[.97,2.995,3.263,146.746],[1,2.651,2.799,145.81]]
 const collar=(u,t,d=0)=>{
   const a=TAU*u,[x,z,h]=spline(welt,t),r=sin(a),f=cos(a)
   const standing=smooth(.24,.843,t),fold=smooth(.857,1.,f)
   const ease=.16*standing-.253*fold*standing+.175*standing*f
   // Leave a short notch over the top stop. The uncut inner welt
   // closes the bottom of the notch when viewed from above.
   const nick=.131*max(0,f)**461*smooth(.407,.829,t)*smooth(.96,.871,t)
   return [(x+d)*r,h-.198*f+ease-nick,-.85-.936*smooth(.187,.824,t)+(z+d)*f-.504*nick]
 }
 // Cut the hem directly on the yoke. Invert the chest chart at
 // the azimuth of each collar section, turn its edge under the
 // adjacent inlays, then grade into the original standing oval.
 const stand=(u,t,d=0)=>{
   const p=collar(u,t,d)
   if(t>=.314)return p
   const a=TAU*u,r=sin(a),f=cos(a),az=atan2(abs(r),f)
   let angle=az
   for(let j=0;j<3;j++)angle-=(angle-.194*sin(2*angle)-az)/(1.-.388*cos(2*angle))
   const back=smooth(-.21,.897,-f)
   const h=142.556-.296*r*r+1.211*back+.116*G(r,.19)*max(0,f)
   const roll=smooth(.003,.047,t)
   const rise=3.31*t-.081*roll
   const footprint=.391+.104*r*r+.188*back-.092*G(r,.174)*max(0,f)
   const q=surface(r<0?-1:1,angle/PI,h+rise,roll*(footprint+d)-.034)
   anchor(1)
   const blend=smooth(.039,.314,t)
   return [mix(q[0],p[0],blend),mix(q[1],p[1],blend),mix(q[2],p[2],blend)]
 }
 grid(180,74,(u,t)=>{
   const p=stand(u,t)
   return [...p,(t-.079)*6.88,u*(.307*139),8.86]
 },edge,mould,true)
 seam(u=>stand(u+.5,.072,.009),.041,soft,mould,180,8)
 // Stop the lower cords under the binding of the slider. The upper
 // pair turns inside the split, capturing a narrow folded facing.
 for(let [t,r,c] of [[.322,.062,pewter],[.431,.068,coal],[.749,.062,champagne],[.838,.056,coal]]){
   const gap=t<.4?.0139:t<.5?.017:.0021
   seam(u=>collar(mix(gap,1.-gap,u),t,.014-.122*(2*u-1)**146),r,c,metal,174,8)
 }
 for(const s of [-1,1]){
   strip((u,t,d)=>{
     const v=.374+t*(.378-.011*u)
     const base=.00067+.00097*t*t
     const lap=.0184-.0036*t+.00143*cos(PI*t)
     const lift=smooth(0.,.146,u)*smooth(1.,.845,u)*smooth(.0,.147,t)*smooth(1.,.912,t)
     const p=collar(s*(base+u*lap),v,-.076+lift*(.115+d+.034*G(u-.172,.233)))
     return [...p,.473+.527*u,1.99*t,1.]
   },[.054,.086,.105],mould,14,26,.024)
 }
 // Slider assembly. Draft hard parts at their *finished* scale on
 // the inclined collar. The teeth rise behind the two guide flanges.
 // The top stops are captured between the slider and the folded tape.
 {
   const grade=fitPilot
   const bed=surface(1,0,143.49)
   grade(bed,0)
   anchor(1)
   fitPilot=null
   const incline=.21,c=cos(incline),s=sin(incline)
   const seat=(x,y,d)=>[x,bed[1]+.313+c*y+s*d,bed[2]-.041-s*y+c*d]
   const steel=[.346,.421,.464],satin=[.599,.628,.635],brass=[.849,.641,.419]
   const blue=[.118,.19,.233],graphite=[.064,.087,.113]
   const plate=hardwarePlate
   const gasket=(x,y,d)=>seat(x,y,d-.079*x*x)
   plate(gasket,[0,.094,.81,1.096,.268],-.154,.091,.062,edge,mould)
   for(const side of [-1,1]){
     const x=side*.372
     plate(seat,[x,.915,.159,.119,.079],.044,.235,.037,brass)
     plate(seat,[x,.973,.096,.024,.019],.223,.244,.008,steel,metal,null,16)
   }
   // A narrow exit channel rises into the flared wing of the casting.
   const wing=(x,y,d)=>seat(x*(.777+.314*smooth(-.52,.38,y)),y,d)
   plate(wing,[0,-.023,.671,.877,.263],.064,.309,.069,satin,metal,null,48)
   plate(wing,[0,-.021,.579,.788,.19],.27,.347,.036,blue,metal,null,40)
   for(const side of [-1,1]){
     const x=side*.439
     plate(seat,[x,.483,.077,.077,.074],.328,.364,.014,steel,metal,null,24)
     plate(seat,[x,.483,.048,.048,.046],.36,.377,.007,champagne,metal,null,24)
   }
   // A saddle bridges the free cross-bar. The open underpass allows
   // the bar to rotate independently of the cast wing.
   const bridge=(y,d,x)=>seat(x,y,d-.289*x*x)
   plate(bridge,[.201,.563,.501,.265,.149],-.189,.189,.044,brass,metal,
         [.174,.561,.183,.126,.075],48)
   plate(seat,[0,.138,.106,.309,.101],.806,.844,.016,graphite)
   plate(seat,[0,.127,.032,.198,.031],.833,.856,.011,satin)
   // The pull hangs clear of both the bail and the teeth, stopping
   // against the sloped placket. Its wide lower eye takes a glove cord.
   const angle=.177,ca=cos(angle),sa=sin(angle)
   // The free tab has a rigid bearing on the collar, registered by
   // the zipper slot. Store distances from its transverse pivot in UV.
   const hinge=seat(0,.111,.561),moving=n
   anchor(1,47)
   const tab=(x,y,d)=>seat(x,.111+ca*y+sa*d,.561-sa*y+ca*d)
   const taper=(x,y,d)=>tab(x*(.912-.071*smooth(.11,-1.18,y)+.318*smooth(-1.,-2.417,y)),y,d-.117*x*x)
   plate(taper,[0,-1.221,.487,1.313,.192],-.079,.078,.042,brass,metal,
         [0,-1.209,.293,1.112,.129],48)
   // The recessed grip carries the same two ceramic wings and round
   // locator as the belt clasp, with three raised ridges below.
   plate(taper,[0,-1.263,.452,.602,.109],-.084,.106,.043,steel)
   plate(taper,[0,-1.263,.364,.531,.073],.097,.147,.022,graphite,mould)
   for(const side of [-1,1]){
     grid(6,18,(u,t)=>taper(side*(.18+.078*u)*t,-.921-.35*t+.101*u*(1.-.73*t),
        .147+.021*(sin(PI*u)*sin(PI*t))**.45),pearl,ceramic,false,-side)
   }
   plate(taper,[0,-1.161,.067,.067,.066],.141,.168,.01,champagne,metal,null,24)
   plate(taper,[0,-1.161,.041,.041,.04],.162,.184,.009,petrol,glaze,null,24)
   for(let j=0;j<3;j++){
     const w=.168+.03*j
     plate(taper,[0,-1.436-.106*j,w,.031,.028],.139,.184,.017,j===2?champagne:steel,metal,null,24)
   }
   for(let i=16*moving;i<n*16;i+=16){
     V[i+12]=V[i+1]-hinge[1]
     V[i+13]=V[i+2]-hinge[2]
   }
   fitPilot=grade
 }
 anchor(0)

}
