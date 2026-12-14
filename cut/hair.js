// Guide rods in centimetres. Each set of three represents a section of
// outer hair, a middle layer and shorter growth underneath. See study.md.
import {mix,smooth} from './motion.js'
export const GUIDES=192,NODES=29,FIBRES=128,SAMPLES=56
export function createHair(swept=false,forehead=null,cranialField=null){
 const {sin,cos,PI,sqrt,max,min,abs,exp,floor,hypot}=Math
 const n=GUIDES*NODES, rest=new Float32Array(n*4)
 const buffer=new Float32Array(n*8+GUIDES*8+16)
 const curr=buffer.subarray(0,n*4),frame=buffer.subarray(n*4,n*8),links=buffer.subarray(n*8,n*8+GUIDES*4)
 const layers=buffer.subarray(n*8+GUIDES*4,-16)
 const pads=buffer.subarray(-16)
 const prev=new Float32Array(n*4),aim=new Float32Array(n*4),goal=new Float32Array(n*4)
 const length=new Float32Array(n),free=new Float32Array(n),area=new Float32Array(n)
 const pin=new Uint8Array(GUIDES),family=new Uint8Array(GUIDES)
 const neighbours=[]
 let seed=9211
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const bell=(x,scale)=>exp(-x*x/(scale*scale))
 // Interpolate in distance, including a one-sided tangent at each end.
 function spline(points){
   let s=[0]
   for(let i=1;i<points.length;i++){
     const a=points[i-1],b=points[i]
     s[i]=s[i-1]+max(.0001,hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]))
   }
   return t=>{
     let x=t*s[s.length-1],i=1
     while(i<s.length-1&&x>s[i])i++
     const a=max(0,i-2),b=i-1,c=i,d=min(i+1,s.length-1)
     const h=s[c]-s[b],v=(x-s[b])/h,u=1-v
     return points[b].map((p,k)=>p*u*u*(1+2*v)+points[c][k]*v*v*(1+2*u)+
       h*v*u*(u*(points[c][k]-points[a][k])/(s[c]-s[a])-v*(points[d][k]-points[b][k])/(s[d]-s[b])))
   }
 }
 // The part terminates at the crown. Along the occiput the lower layers
 // instead emerge from the back of the skull, close to the nuchal line.
 function groom(g){
   const side=g<96?-1:1,i=g%96,bay=floor(i/3),layer=i%3
   const deep=layer*.5,o=1-deep,heavy=side>0
   const wave=sin(1.73*bay+side*.87+.81*layer),lump=sin(bay*.84+side*3.76)
   const v=.13*(rand()-.5),h=(rand()-.5)*.13
   // Optical width, clumping, flyaway spread, local pigment.
   let cut=1,split=0,silk=1,lighten=0
   let points,kind,tail,spread,amplitude=1,phase=0,hard=8,sub=0
   // In these cross sections x is distance from the midline on this side.
   // The softer parting and the brow pieces follow the actual hairline.
   function part(z){
     const x=-1.84+.16*(7.6-z)+.067*sin(z*1.23)+.012*cos(z*6.41)+.088*wave
     const y=162.64+11.27*sqrt(max(.01,1-((z+1.1)/10.85)**2-(x/7.47)**2))
     return [side*x+.031+.077*deep,y-.07,z]
   }
   if(swept && bay<4){
     // Curtain fringe. Follow the off-centre part over the brow, then
     // turn the ends across the temple as they settle against the skin.
     kind=0
     const z0=4.57-.47*bay+1.08*deep+.34*lump
     const begin=part(z0)
     const ridge=(heavy?[-.716,.612,2.16,3.71]:[1.292,2.262,3.29,4.37])[bay]+.26*deep+.094*lump
     const bridge=(heavy?[-.146,1.424,3.458,5.21]:[1.46,2.539,4.262,5.394])[bay]+.112*wave+.181*deep
     const curve=(heavy?[1.301,2.572,4.602,5.88]:[2.153,3.452,4.819,6.166])[bay]+.169*lump+.165*wave+.136*layer
     const tail=(heavy?[4.861,7.293,7.214,6.892]:[4.832,6.371,6.935,6.809])[bay]+.559*wave-.174*lump-.306*deep
     const y=(heavy?[161.59,161.824,158.763,155.416]:[161.903,161.666,158.706,156.181])[bay]+.389*deep-.298*wave+.284*lump+(bay===3?wave*1.76-.463*layer:0)
     const z=8.85-.19*deep-.065*tail**2-.039*bay**3+.164*wave
     const bend=[-.296,-.195,.339,.33][bay]+.162*wave-.24*deep
     points=[begin,
       [mix(begin[0],ridge,.46)+.18,172.75+.537*o,z0+1.583],
       [ridge+.176*deep,170.879+.453*o,8.829-.054*ridge*ridge+.085*lump+.391*o],
       [bridge,167.913+.233*wave+.417*o,9.927-.059*bridge**2+.101*wave+.538*o],
       [curve,165.34-.043*bay**3+.29*o,9.857-.068*curve**2+.478*o+.159*wave],
       [mix(curve,tail,.405)+bend,mix(y,165.29,.239),mix(z,9.407-.078*curve**2,.541)+.35*o],
       [tail,y,z+v]]
     // A few shorter, looser pieces break across the opening, out
     // of phase with the longer curls at the outer brow.
     if(bay===0&&layer===2){
       points[3]=[heavy?-.1:1.294,167.67,9.63]
       points[4]=[heavy?.292:.961,165.31,9.41]
       points[5]=[heavy?.932:1.275,163.72,9.135]
       points[6]=[heavy?2.664:3.498,heavy?161.729:162.027,8.74]
     }
     if(bay<2&&layer<2){
       // Tipping away from the eyes, alternate which sections have
       // the longer, looser arc. End lengths are independent of loft.
       const kick=heavy===(bay===1)?1:-1
       const flip=(.571-.92*layer)*kick
       points[4][0]+=.392*flip
       points[5][0]+=.613*flip
       points[5][1]-=.814*flip
       points[6][1]-=.825*flip
     }
     if(bay===2&&!heavy){
       // Turn out in front of the ear below the outer canthus. Keep
       // the interior layer off the lashes even in a fast head turn.
       points[5][0]+=.49
       points[5][1]+=.41
       points[5][2]-=.456
       points[6][0]+=.28
       points[6][2]-=.39
     }
     if(!heavy&&bay===3){
       // Face-framing flyaways end at staggered depths in front of
       // the temple, letting the short layer turn towards the ear.
       const length=[156.581,157.726,159.462][layer]
       const z1=[4.385,4.572,4.643][layer]
       const end=[6.681,6.751,6.103][layer]
       points[5]=[6.592+.254*wave,162.832+.173*layer,6.755-.56*deep]
       points[6]=[end+.34+.186*wave,mix(length,162.832,.53),5.233+.319*wave]
       points.push([end,length,z1])
     }
     cut=(heavy?[.241,.428,.537,.62]:[.19,.383,.461,.311])[bay]+.058*o+.071*wave
     if(bay===0&&layer===2)cut*=heavy?.527:.365
     silk=.858+.042*bay+.111*o
     lighten=.032+.028*o+.015*lump
     spread=.449+.036*bay+.102*deep
     amplitude=.077;hard=10;sub=max(0,.119*deep+.055*wave)
   }else if(!swept && bay<3){
     // Three short wisps, independent of the long lengths. Kept narrow
     // around the eye and curled away just in front of the tragus.
     kind=1
     const q=(bay+layer*.29)/2.68,b=heavy?.27:-.22
     const x=side*-1.77,y=159.13-2.06*q+.89*wave-1.16*lump
     points=[part(7.63-.74*q),
       [x+2.1,169.74+.39*q,8.08-.54*q],
       [4.24+q*.6,168.52+.76*q,7.41-.77*q],
       [5.59+.91*q,165.91+.35*q,6.26-.97*q],
       [6.72+.72*q,163.05+.76*q,4.69-1.23*q],
       [7.16+.49*q+b,160.88,3.31-1.13*q+.21*wave],
       [7.36+.21*q+b+.077*lump,159.92+.41*wave,3.08-.71*q+.18*lump],
       [7.2+.27*q+v+b+.18*wave,159.14+.217*wave,3.02-.46*q+.27*lump],
       [6.75+.38*wave+b+.28*q,y+.36,3.16-.67*q+.3*lump+.55*wave]]
     spread=(heavy?.174:.151)*(.64+.42*q);amplitude=.19;hard=15;sub=.26*deep
     // A few strands on the tucked side stay in front of the ear.
     // Stagger the ends. Only the wispiest one reaches the jaw.
     if(!heavy&&bay===0){
       const w=layer*.5
       const reach=layer===0?154.21:layer===1?155.62:157.23
       points=[part(7.046-.21*w),
         [3.29,169.04+.44*w,7.647-.788*w],
         [4.554+.65*w,167.804+.83*w,7.466-.638*w],
         [5.15+.736*w,165.34+.287*w,7.184-1.27*w],
         [6.264+.762*w,162.933+.337*wave,5.346-.981*w],
         [6.638+.55*w,160.37+.184*wave,4.805-1.19*w],
         [6.517+.473*w,158.278,4.729-1.371*w],
         [6.26+.791*w,156.93,5.175-1.261*w]]
       if(layer<2)points.push([6.254+.197*w,reach+.57,5.237-1.427*w])
       points.push([6.742-.301*w,reach-.373+.258*wave,5.118-1.392*w])
       amplitude=.258
       spread=.186+.102*w
       cut=1.934-1.391*w;silk=1.09;split=.716;lighten=.048
       sub=.103*deep;hard=11
     }
   }else if(heavy && bay<11){
     // A loose section lies over the clavicle. The front edge is shorter
     // and approaches the cheek. The back edge turns over the shoulder.
     kind=2
     const first=swept?4:3
     const q=(bay-first+.127*layer)/(10.3-first)
     const z=7.67-3.09*q+v,f=swept?.46:0,root=part(z)
     const x=6.94+1.92*q+.65*o
     const y=114.18+6.8*deep+4.3*wave+3.2*lump+5.1*q+9.43*bell(q,.12)
     const cheek=bell(q-.08,.138)
     const lay=7.21+5.71*q+.91*o-.84*f-.67*cheek
     const bend=.63*cos(3.9*q-.66)+.36*wave
     points=[root,
       [.417+1.06*q,root[1]+.946+.37*o+.082*wave,z+.73+.271*o+.029*lump],
       [3.28+1.65*q,168.805+2.*q+.72*o+.115*wave,z+.64-.178*q+.412*o],
       [4.97+2.46*q,166.01+2.84*q+.47*o,7.84-3.81*q+.46*o],
       [5.91+2.73*q+.46*o-.44*cheek,162.37+1.41*q,6.96-4.63*q+.54*o+.62*cheek],
       [x+.16-.31*cheek,158.78+.83*q,5.11-3.16*q+.43*o+1.01*cheek],
       [x-.48+1.17*q+.51*lump-.52*cheek,154.21+.68*q,4.61-2.93*q+.39*o+1.51*cheek],
       [x-.72+1.42*q+.24*lump-.59*cheek,150.08,4.77-1.31*q+.68*o+1.36*cheek],
       [lay-.63,145.18,6.32-1.41*q+.71*o],
       [lay-.78+bend,140.24,8.54-1.23*q+o],
       [lay+.35+bend,134.56,12.39-2.91*q+1.39*o],
       [lay+1.12+.43*wave,130.83,13.22-2.93*q+1.02*o]]
     tail=[lay-.91+.74*lump+.69*wave,min(127.1,y),10.49+1.9*o+1.33*lump-1.09*q]
     if(tail[1]<121)points.push([lay-.1-.73*bend,124,12.47+.86*o-2.02*q])
     points.push(tail)
     amplitude=1.31;phase=1.67+q*4.76-1.86*cheek+.41*wave
     spread=(.354+.19*q+.114*o)*(swept?.82:1)*(1-.33*cheek)
     hard=5;sub=(.052+.11*smooth(.035,.71,q))*deep**1.54
     // The graduated front starts as a light, shorter face frame.
     // Carry the underlayer closer to the cheekbone and let the
     // outer layer fall forward of the longer shoulder section.
     const start=swept?4:3
     const u=bay-start,a=1.-.5*layer
     const edgeWave=sin(.77*bay+layer*.317)
     if(u===0){
       const high=layer===2
       const z=points[0][2]
       const cheek=6.3+.387*wave+.33*o
       points=[points[0],
         [.21+.13*wave,171.36+.51*o,z+1.06+.41*o],
         [3.154+.27*o,169.14+.63*o,z+1.19+.27*o],
         [4.391+.33*o,166.18+.684*o,9.164+.192*wave],
         [5.131+.35*o+.18*wave,163.402+.487*o,8.55+.23*o+.269*wave],
         [cheek-.431+.221*o,160.94+.499*o,7.88-.093*o+.357*wave],
         [cheek+.524+.334*o,158.114+.179*wave,6.768+.347*o+.293*wave],
         [cheek+.347,155.39+.134*lump,6.204+.18*wave],
         [cheek-.432,152.016+.619*wave,6.46+.32*wave+.483*o],
         [cheek-1.013+.49*o,149.362+.7*wave,7.56+.54*o],
         [cheek-.481+1.21*wave,145.101+1.958*layer+.183*wave,9.102+.734*wave]]
       if(!high){
         points.push([cheek+1.651+.53*lump,140.43+3.736*layer,10.481+.957*o])
         if(layer===0)points.push([cheek+1.892,135.462+.71*edgeWave,12.96+.44*wave])
       }
       spread=.305+.075*o;amplitude=.438
       sub=.004*deep;hard=7
       cut=.399+.181*o
       split=.971;silk=.961+.21*o;lighten=.114
     }else{
       const branch=u<4?1:0
       const tier=.489-.64*(u==3)+.37*o
       for(const p of points){
          const h=p[1]
          p[0]+=(branch*1.11-.544)*bell(h-159.4,3.82)
          p[0]+=(.651*branch+.66*wave)*bell(h-149.,3.872)
          p[2]+=(branch*.716+.236*o-.16)*bell(h-164.13,6.3)
          p[2]+=(.574*lump+.217*wave)*bell(h-158.11,4.43)
          p[2]+=tier*bell(h-143.622,8.125)
       }
       if(u==1){
         points.at(-1)[1]+=3.126+1.764*layer
         spread*=.812
       }
       cut=.821+.146*o
       split=max(.764,1.-.023*u)
       silk=.837+.077*a
       lighten=.076*edgeWave+.082*o
     }
     // Shape the front over the outer end of the brow. The shorter
     // layer turns in at the jaw. The heavier section continues down
     // over the shoulder before turning out again at the seam.
     const edge=smooth(4.33,.12,u),parting=swept?.167:1
     const arch=(.68+.32*o)*parting*edge
     const recoil=.547*sin(u*.98+.39*layer)+.22*lump
     for(let j=1;j<points.length;j++){
       const p=points[j],h=p[1]
       const fall=bell(h-166.16,3.735)*arch
       const lift=bell(h-169.62,2.982)*arch
       const dip=bell(h-151.8,5.398)
       const returnToJaw=bell(h-155.21,3.65)
       const coil=bell(h-138.64,7.89)
       p[0]+=-1.28*fall-0.846*(.372+.635*edge)*dip
         -0.714*returnToJaw*(.571+.293*o)+1.21*recoil*coil
       p[1]+=.376*lift-.324*fall
       p[2]+=0.62*fall+.217*lift+.162*recoil*returnToJaw+.194*dip*edge
     }
     if(u===0){
       cut*=0.689
       spread*=1.06
     }else{
       const lead=smooth(5.54,1.26,u)
       amplitude*=.694+.336*lead
       lighten+=.059*lead-.027*deep
       spread*=.857+.104*wave
     }
   }else if(bay<21){
     // Hair is combed OVER the superior helix, IN behind the ear, then
     // follows the mastoid before it is free to clear the collar.
     kind=3
     const first=heavy?11:swept?4:3
     const l=(bay-first+.146*layer)/(20.33-first)
     const q=heavy?.23+.77*l:l
     const edge=1-q
     const z=(heavy?4.64:swept?6.58:7.57)-(heavy?6.8:swept?8.74:9.77)*l+v
     const root=part(z)
     const helix=7.16+.53*o+.16*lump
     // Leave clearance for the inner fibres on the underside of the
     // temple section, just before the strands turn down behind the ear.
     const lift=.284*(1-smooth(.025,.146,q))
     const top=7.44+.69*o+v
     const land=11.32-4.92*q+1.08*o+wave*.34
     const end=105.96+11.71*edge+deep*6.18+wave*2.63+3.25*lump
     points=[root,
       [root[0]+1.96+q*.49,root[1]+.51+.22*o-.83*q,z+.43+.14*o],
       [4.74+1.07*q+.33*o,168.26+1.56*q+.72*o,
         z-.23-q*1.8+.41*o],
       [6.35+.42*o+.87*sin(q*PI),164.54+2.66*q+.36*o,5.61-12.08*q+.35*o],
       [top-.52*q*q,162.22+3.2*q+.45*o,2.74-11.6*q+.32*o],
       [helix+.23-.99*q*q,162.67+.67*q+.28*o+lift,-.47-9.46*q-.32*lift],
       [helix-.06-1.41*q*q,160.73+.31*q+.21*lift,-2.74-7.21*q-.63*o-.26*lift],
       [helix-.16-1.12*q,156.62+.42*q,-3.22-6.52*q-.94*o],
       [helix+.22-1.52*q,151.26,-3.97-4.86*q-1.24*o],
       [land-1.87-.61*o,146.6,-5.43-4.22*q-1.3*o],
       [land-1.15,141.41,-7.39-2.61*q-1.24*o],
       [land+.13,134.16,-8.57-2.14*q-1.51*o],
       [land+.65*wave,126.71,-8.77-2.6*q-1.57*o]]
     if(end<118.4)points.push([land-.31*lump,121.72,-9.27-1.76*q-1.42*o])
     points.push([land-.43+.98*wave,min(end,123.63),-9.12-2.51*q-1.52*o+.73*lump])
     spread=.38+.16*o+.12*q;amplitude=1.27;phase=2.09*side+4.74*l
     hard=7;sub=.161*deep**1.63
   }else{
     kind=4
     const q=(bay-21+.116*layer)/10.28,edge=1-q
     const x=6.44*edge,fan=(6.81+1.04*o)*edge
     // Length through the occiput is staggered. Narrow strands from
     // under the centre of the part can reach the lower back without
     // giving the haircut a dead-straight edge.
     const under=smooth(.5,.95,q)
     const y=102.12+(7.68-6.93*under)*deep+4.88*edge+wave*3.1+1.49*lump
     // The visible layer fans down from the crown. Successive layers
     // originate farther down the occiput, behind the first ones.
     const z=-2.24-.89*q-.86*deep+.109*lump,r=part(z)
     const whirl=side*(.431-.39*q-.246*deep)
     r[0]+=whirl-.173*edge
     points=[r,
       [r[0]+2.463*edge+.24*side+.084*wave,r[1]-.459-.67*q+.142*o,z-.901-1.336*q-.22*o],
       [4.87*edge+.122*wave+.306*side,171.07-1.032*q+.358*o,-5.47-2.872*q-.45*o],
       [6.12*edge+.134*side,167.61-.528*q+.188*o,-7.67-2.993*q-.62*o],
       [x-.24,163.18,-9.61-1.76*q-.96*o],
       [x-.45,158.6,-9.93-1.32*q-1.14*o],
       [x-.54,151.82,-9.04-1.44*q-1.81*o],
       [x-.91,146.55,-9.53-1.42*q-1.54*o],
       [fan-.27,141.49,-9.98-1.57*q-1.43*o],
       [fan+.37*wave,134.12,-10.89-1.34*q-1.49*o],
       [fan+.18*wave,126.9,-11.31-1.27*q-1.88*o],
       [fan+.22*wave,118.76,-10.61-1.44*q-1.75*o],
       [fan-.22+.93*wave,min(y,116.67),-10.72-1.7*q-1.32*o+.84*lump]]
     spread=.487+.176*o;amplitude=1.19;phase=1.75+side*3.2*edge
     hard=5;sub=.291*deep**1.56
   }
   // Together at the root, then alternating broad and narrow sections
   // as the gradient of the cut exposes the ends. Style neighbouring
   // rods on the same bend before adding the finer individual wave.
   const rear=kind>2,lane=bay+(side>0?.23:-.37)
   const ridge=sin(lane*.83+side*2.13),groove=sin(lane*1.331-.542*side)
   const fallPhase=.463*lane+.791*ridge+side*1.94-.315*deep+.073*wave
   if(rear){
     const taper=.44+.56*smooth(4,15,bay)
     const high=smooth(.1,.94,groove*.41+ridge*.47)
     const lift=4.73*high+3.79*deep*deep*(1.-.83*smooth(25,31,bay))+.839*lump
     // Reshape only the tail. Do not move a tip above the penultimate rung.
     const last=points.length-1
     points[last][1]=min(points[last-1][1]-2.88,points[last][1]+lift*taper)
     cut=0.847+.108*deep+.053*groove
     split=0.79*(.644+.31*ridge)
     silk=.92+.13*groove+.079*lump
     lighten=-(.046+.071*deep)+0.168*(.553*ridge+.349*groove+.64*high)
   }
   const curve=spline(points),start=g*NODES
   // Put a larger share of the samples along the ear and the part.
   // Each layer is grown from its own root on the scalp.
   const short=kind<2
   const curl=phase+.21*wave+.63*lump+.41*deep
   const wavelength=19.7+1.36*wave+2.38*lump
   for(let j=0;j<NODES;j++){
     const a=j/(NODES-1),t=sub+(1-sub)*a*(short?1:.583+.417*a)
     let [x,y,z]=curve(t)
     const away=short?smooth(.28,.59,t):smooth(.119,.35,t)
     let fall=amplitude*(.219*away+.791*smooth(159,121,y))
     const theta=(163-y)*(2*PI/wavelength)+curl
     const shape=rear?smooth(164.,144.,y):0
     const p=fallPhase+.298*(151-y)+.71*smooth(142.,103.,y)+.19*sin(.403*(149-y)+.64*lane)
     const lift=smooth(153.4,119.,y)
     const approach=(.36+.64*lift)*shape
     const pinch=bell(y-152.,5.6)*smooth(4.1,8.74,x)
     const end=smooth(132.,106.,y)*shape
     const amplitudeAcross=(.924+.226*ridge+.232*groove+.386*end)
     x+=fall*(1.27*sin(theta)+.37*cos(1.76*theta+.76*wave))*(1.-shape*.81)+.041*wave
     z+=fall*(1.16*cos(theta+.49)+.36*sin(1.6*theta+side))*(1.-shape*.81)+.04*lump
     x+=approach*1.935*amplitudeAcross*(sin(p)+.166*cos(1.628*p+lane))
       +end*1.97*(.52*groove+.491*sin(.84*lane))-1.13*pinch*shape
     z+=approach*1.783*(cos(p-.51)+.246*sin(p*1.83-.36*lane))-.35*end*ridge
     if(bay>=26&&layer>0){
       // The exposed locks impart a broad wave to the finer ones
       // beneath. Comb the underlayer across the divide at the nape.
       const w=smooth(25.,31.,bay)*sqrt(deep)*smooth(146.,119.,y)
       const pitch=.224*(141-y)+side*1.63+.941*(bay-28.)-1.04*layer
       x=mix(x,(31-bay)*.712+.712*side+1.56*sin(pitch),.857*w)
       z=mix(z,-11.72+1.24*cos(pitch-.461),.638*w)
     }
     // Roll over the skull, keeping the inner ends under the root layer.
     const dx=x/7.46,dy=(y-162.59)/11.28,dz=(z+1.14)/10.63
     const r=sqrt(dx*dx+dy*dy+dz*dz)
     const seam=-1.84+.16*(7.6-z)+.067*sin(z*1.23)+.012*cos(z*6.41)
     const lateral=abs(side*x-seam)
     const crest=1-exp(-lateral*.61)
     const front=bell(z-6.16,3.32)
     const roll=.014*bell(lateral-3.47,2.66)*front
     const deepPart=smooth(1.4,7.21,z)
     const loft=(.055+.026*heavy+roll+.008*heavy*front)*crest
     const secondary=sin(z*2.38+.44*x)+.42*cos(z*3.94+.68*x)
     const outer=1.017+loft-.011*deep+.011*secondary+.006*wave+.008*lump+.061*(1.-deepPart)*(1-crest)+.014*(kind===4)*bell(y-170.1,3.81)
     const full=smooth(-.016,.069+.008*wave+.008*lump,a)
     const target=mix(.923,outer-.014*deep,full)
     const fit=smooth(159.19,164.49,y)*(kind===0?1-smooth(.13,.52,a):1)
     const f=mix(1,target/max(.52,r),max(fit,1-full))+(kind===0?.043:0)*bell(a-.269,.136)*(.617+.512*o)
     const m=start+j,k=m*4
     rest[k]=side*x*f
     rest[k+1]=162.59+(y-162.59)*f+h
     rest[k+2]=-1.14+(z+1.14)*f
     if(cranialField&&(kind>=2||kind===0&&rest[k+1]>165.7)&&j>0&&rest[k+1]>161.34){
       // Ease a rooted lock over the cranium and diminish the lift
       // towards the ear. Blend the two depths to avoid a hard contact.
       const X=rest[k],Y=rest[k+1]-161,Z=rest[k+2]+.49
       const D=hypot(X,Y,Z),el=Math.asin(min(1,Y/D))*144/PI
       const az=Math.atan2(abs(X),Z)*144/PI
       const col=min(143,floor(az)),row=min(71,floor(el)),l=row*145+col
       const r=mix(mix(cranialField[l],cranialField[l+1],az-col),
           mix(cranialField[l+145],cranialField[l+146],az-col),el-row)
       const fan=smooth(.0,0.148,a),fade=kind===0?smooth(4.7,6.8,Y):smooth(.34,3.04,Y)
       const height=0.217+0.466*o+0.071*wave+.046*lump
       const diff=r-.09+fan*(height+.09)*(0.874+0.126*smooth(3.,7.2,Y))-D
       const scale=1+.5*fade*(diff+sqrt(diff*diff+.015))/D
       rest[k]=X*scale;rest[k+1]=161+Y*scale;rest[k+2]=Z*scale-.49
     }
     rest[k+3]=spread*(.27+.73*smooth(.02,.258,a))*(1-.41*smooth(.7,1.,a))*(rear?1-.196*smooth(151.,119.,y):1)
     if(j)length[m]=hypot(rest[k]-rest[k-4],rest[k+1]-rest[k-3],rest[k+2]-rest[k-2])
     // Mobility follows the section's exit from the scalp, not its age.
     let loose=short?(kind===0?.158+.097*o+.047*wave:cut>1.?.341:.12)*smooth(.369,.933,a):
       smooth(164.,145.,y)*(.245+.755*smooth(152.,121.,y))
     free[m]=loose
     area[m]=short?0:rest[k+3]*smooth(162,147,y)
   }
   pin[g]=max(2,hard-floor(sub*15))
   family[g]=kind
   layers.set([cut,split,silk,lighten],4*g)
 }
 for(let g=0;g<GUIDES;g++)groom(g)
 // Two material endpoints are constant along each rod. Keep them in
 // double precision so switching gravity reproduces the same solver.
 const earthShape=new Float64Array(n),floatShape=new Float64Array(n),mobility=new Float64Array(n)
 for(let i=0;i<n;i++){
   earthShape[i]=.021+.166*(1-free[i])**3
   // The curl leaving the ear retains more of its shape than
    // the free lengths, which can trail the rotating shoulder.
    floatShape[i]=.0013+.108*(1-smooth(0,.39,free[i]))**3
   mobility[i]=family[floor(i/NODES)]===0?free[i]*1.33:smooth(.018,.354,free[i])
 }
 // Hair gathered over the right ear. Resample the path in *centimetres*
 // from the last rooted segment. Length consumed rounding the helix has
 // to come from the hanging end, including in the upper layers.
 const slipped=rest.slice()
 for(let g=0;g<GUIDES;g++){
   if(family[g]!==2)continue
   const first=g*NODES,last=first+NODES-1
   const bay=floor(g%96/3),layer=g%3
   const u=(bay-(swept?4:3))/(swept?6:7),high=1-.5*layer
   const a=.46*sin(.94*g)+.54*cos(1.72*g)
   const p=i=>Array.from(rest.subarray(i*4,i*4+3))
   const dist=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
   let cap=first+pin[g]-1
   while(cap<last && rest[(cap+1)*4+1]>166.81+.58*u)cap++
   const root=p(cap),profile=[root]
   const x=7.34+.56*high+.09*a
   if(root[1]>166.42)profile.push([max(root[0]+.46,6.06+.69*u+.43*high),
     165.31+.81*u+.14*a,min(root[2]-.65,5.53-2.36*u+.17*high)])
   if(root[2]>3.13)profile.push([x+.16,162.91+.94*u+.33*high,2.38-1.21*u])
   profile.push([x+.39,162.74+.84*u+.39*high+.09*a,.24-1.55*u],
     [x+.32,162.18+.42*u+.45*high,-1.65-1.62*u],
     [x+.02,160.33+.22*a,-2.64-1.28*u-.47*high],
     [x-.46,157.62+.29*u,-2.45-1.14*u-.39*high],
     [x-.53+.48*u+.34*a,154.42,-1.27-1.79*u-.37*high],
     [x-.12+1.64*u+.35*a,151.21,.76-1.56*u+.13*high])
   // The contact path stops before the shoulder. Preserve the original
   // waves and free ends by following the same path from the clavicle.
   for(let i=cap;i<=last;i++)if(rest[i*4+1]<146.46)profile.push(p(i))
   const splineAt=spline(profile)
   const samples=141,table=Array.from({length:samples},(_,i)=>splineAt(i/(samples-1)))
   let j=1,travel=0,base=0
   for(let i=cap+1;i<=last;i++){
     travel+=length[i]
     let gap=dist(table[j],table[j-1])
     while(base+gap<travel&&j<samples-1){
       base+=gap;j++;gap=dist(table[j],table[j-1])
     }
     const t=(travel-base)/max(.00001,gap)
     for(let c=0;c<3;c++)slipped[i*4+c]=mix(table[j-1][c],table[j][c],t)
   }
 }
 // The hanging shape includes the load of the lengths below it. As
 // gravity falls away, unroll the bend over the shoulder and recover the
 // intrinsic splay between adjacent locks. Rotate segment vectors, never
 // stretch the free curve. This is its stress-free target, not its motion.
 const released=rest.slice(),turn=new Float32Array(n),plane=new Float32Array(GUIDES*2)
 for(let g=0;g<GUIDES;g++){
   if(family[g]<2)continue
   const rear=family[g]>2,s=g<96?-1:1,bay=floor(g%96/3)
   // As gravity falls away the inside layers have a shorter lever
   // than the top layer. Release at the ear, allowing the temple and
   // crown sections to fan out separately.
   const out=1-.5*(g%3),u=family[g]===4?(bay-21)/10:(bay-3)/17
   const crown=family[g]===4
   const sector=crown?u:(bay-(s>0?11:3))/(s>0?10:18)
   const sweep=sin(.686*bay+.68*s),scatter=.39*cos(1.19*bay+1.02*(g%3))+.61*sweep
   // Keep neighbouring locks in broad waves. A different pitch
   // on every guide made the tips read as rigid, radiating spikes.
   const side=crown?.381-.269*u:rear?.652-.356*sector:.568+.146*sweep
   const loft=(crown?1.079+.489*out+.093*u:rear?1.052+.346*out+.081*sector:1.631+.174*out)
                 +.092*scatter+.099*s-.222*sin(bay*.29-1.01*s)
   const dx=s*(side+.109*sin(bay*.61))-.104,dz=rear?-.94+.337*side:-1.18-.125*(bay-3)
   const d=1/hypot(dx,dz)
   plane[g*2]=dx*d;plane[g*2+1]=dz*d
   for(let j=1;j<NODES;j++){
     const k=(g*NODES+j)*4
     const arc=smooth(crown?166:rear?163:165,crown?141+6*out:rear?139+6*out:145+3*out,rest[k+1])
     turn[g*NODES+j]=loft*arc+(.083*scatter+.176*cos(.47*bay-.62*s))*smooth(135,109,rest[k+1])
   }
 }
 // Let the bend recover over time. Interpolating the entire curve
 // would shorten the lengths and drag them through the upper arm.
 let unweight=0
 function uncoil(value,elapsed,reset){
   const u=reset?value:unweight+max(-1.137*elapsed,min(1.173*elapsed,value-unweight))
   if(u===0||u===unweight){unweight=u;return u?released:rest}
   unweight=u
   // In passage over the shoulder the change in heading is larger than
   // the change of elevation. Turn outwards before settling at the back.
   for(let g=0;g<GUIDES;++g){
     if(family[g]<2)continue
     // Layering changes how much air reaches the tip. Adjacent
     // sections of the same wave respond together.
     const shade=.258*(g%3-1)+.207*sin(floor(g/3)*.854)
     const phase=u+shade*u*(1-u)
     const sweep=family[g]===2?1.047*sin(PI*phase):0
     const h=plane[g*2],l=plane[g*2+1]
     const dx=h*cos(sweep)-l*sin(sweep),dz=l*cos(sweep)+h*sin(sweep)
     for(let j=1;j<NODES;++j){
       const i=g*NODES+j,k=i*4
       const a=turn[i]*phase
       const x=rest[k]-rest[k-4],y=rest[k+1]-rest[k-3],z=rest[k+2]-rest[k-2]
       const p=x*dx+z*dz
       const c=cos(a),s=sin(a),d=(c-1)*p-y*s
       released[k]=released[k-4]+x+d*dx
       released[k+1]=released[k-3]+y*c+p*s
       released[k+2]=released[k-2]+z+d*dz
     }
   }
   return released
 }
 // Never interpolate across a split or from a short piece to a long one.
 for(let g=0;g<GUIDES;g++){
   const adjacent=(family[g+3]===family[g]||family[g]===3&&family[g+3]===4)&&g%96<93
   const inner=g%3>0
   const first=(family[g]===2&&family[g-3]!==2)||(family[g]===1&&g<3)
   const other=first?(g%3===2?g-1:g+1):adjacent?g+3:inner&&g%96>=94?(g+96)%192:g-3
   links[4*g]=other;links[4*g+1]=family[g]
   links[4*g+2]=rand();links[4*g+3]=rand()
   if(adjacent&&!first)neighbours.push(g,other,.079)
   if(inner)neighbours.push(g-1,g,.058)
 }
 // Analytic contact shells in each moving bone's frame. Project along the
 // actual gradient. Radial scaling moves a particle too far along an arm.
 const shells=new Float32Array(56*18)
 // Two words per 1 cm slab. A point can only hit the intersection
 // of the three occupied slabs. End slabs extend to infinity.
 const coverage=new Int32Array(2*3*512)
 const bin=v=>min(511,max(0,floor(v)+256))
 const candidates=(offset,x,y,z)=>coverage[offset+bin(x)]&
      coverage[offset+512+bin(y)]&coverage[offset+1024+bin(z)]
 function indexShell(k){
   const p=shells,i=k/18,word=i<32?0:1536,bit=1<<i
   // Rows of the inverse local frame give the support of the
   // ellipsoid on each world axis, including stretched bones.
   const X=k+7,Y=k+10,Z=k+13
   const det=p[X]*(p[Y+1]*p[Z+2]-p[Y+2]*p[Z+1])+
     p[X+1]*(p[Y+2]*p[Z]-p[Y]*p[Z+2])+p[X+2]*(p[Y]*p[Z+1]-p[Y+1]*p[Z])
   for(let c=0;c<3;c++){
     const j=(c+1)%3,l=(c+2)%3
     const a=p[Y+j]*p[Z+l]-p[Y+l]*p[Z+j]
     const h=p[Z+j]*p[X+l]-p[Z+l]*p[X+j]
     const d=p[X+j]*p[Y+l]-p[X+l]*p[Y+j]
     const r=abs(det)<1e-6?sqrt(p[k+6]):sqrt((a*a/p[k+3]+h*h/p[k+4]+d*d/p[k+5])/(det*det))+.001
     const start=word+512*c
     for(let q=start+bin(p[k+c]-r),end=start+bin(p[k+c]+r);q<=end;q++)coverage[q]|=bit
   }
 }
 let nShells=0,garment,chest,pack=false
 function proxy(b,id,x,y,z,a,h,d){
   const m=id*16,k=nShells
   for(let c=0;c<3;c++){
     shells[k+c]=x*b[m+c]+y*b[m+4+c]+z*b[m+8+c]+b[m+12+c]
     shells[k+7+c]=b[m+c]
     shells[k+10+c]=b[m+4+c]
     shells[k+13+c]=b[m+8+c]
   }
   shells[k+3]=1/(a*a);shells[k+4]=1/(h*h);shells[k+5]=1/(d*d)
   shells[k+6]=max(a,h,d)**2
   indexShell(k)
   nShells+=18
 }
 function colliders(b,eva,drape){
   garment=drape;chest=b;pack=eva
   nShells=0
   coverage.fill(0)
   proxy(b,2,0,163,-1.18,7.56,10.97,10.02)
   proxy(b,2,0,157.7,2.26,6.83,7.2,6.69)
   // In a turn, the returning jaw crosses the descending front layer
   // well below the original cheek ellipsoid. Slide on the lower arc
   // before the finer corrections to individual strands.
   proxy(b,2,0,154.11,4.07,5.22,3.91,5.092)
   proxy(b,2,0,152.78,6.71,3.02,2.761,2.191)
   for(let side=-1;side<=1;side+=2)
     proxy(b,2,side*3.64,156.76,4.22,2.964,4.257,3.80)
   proxy(b,2,0,157.57,7.04,2.4,3.23,4.24)
   for(let s=-1;s<=1;s+=2){
     proxy(b,2,7.42*s,159.45,-.19,1.08,2.86,2.04)
     proxy(b,2,6.91*s,157.75,.15,1.07,1.38,1.54)
   }
   proxy(b,60,7.73,156.16,.879,1.024,1.752,1.017)
   proxy(b,1,0,150,-.63,4.29,7.41,4.32)
   if(eva){
     proxy(b,1,0,146.23,-.78,9.13,3.53,8.32)
     proxy(b,1,0,141.63,-.46,15.33,5.48,9.41)
     proxy(b,1,0,130,.3,14.17,15.87,11.06)
     proxy(b,1,0,130.21,-14.28,13.81,20.27,7.71)
   }else{
     proxy(b,1,0,146.42,-.62,6.42,3.36,5.63)
     proxy(b,1,0,139.3,-.36,15.46,8.48,7.26)
     proxy(b,1,0,128,-1.28,13.34,15.86,9.54)
   }
   for(let s=-1;s<=1;s+=2){
     const arm=s<0?3:25
     proxy(b,1,s*7.02,131.28,5.62,eva?7.71:6.61,eva?8.61:7.43,eva?8.13:7.34)
     proxy(b,arm,s*14.53,138.31,0,eva?5.85:4.74,7.69,eva?6.71:5.62)
     // Upper arm, elbow, then the ulna and outside of the gauntlet.
     // The joint stays covered when the two limb frames fold together.
     proxy(b,arm,s*15.33,128.8,.16,eva?5.3:4.19,9.7,eva?6.49:5.32)
     proxy(b,arm,s*16.85,120.34,.32,eva?4.94:3.78,9.42,eva?5.92:4.73)
     proxy(b,arm+1,s*17.94,114.29,.65,eva?4.91:3.92,7.34,eva?5.28:4.23)
     proxy(b,arm+1,s*20.36,106.64,1.16,eva?5.48:4.43,9.68,eva?6.13:4.85)
     proxy(b,arm+1,s*22.11,97.15,1.92,eva?4.88:3.97,9.03,eva?5.58:4.44)
     proxy(b,arm+2,23*s,75,2.8,3.8,8.7,5.25)
     // Add a separate moving contact for each pair of distal joints.
     // Small gaps let hairs pass between the fingers of an open hand.
     if(s>0){
       for(let i=pads[14]>.5?2:0;i<4;i++){
         const y=[65.11,64.7,65.72,67.91][i],z=5.82-2.11*i
         proxy(b,arm+5+i*3,20.99,y+1.11,z,.82,1.88,.843)
         proxy(b,arm+3+i*3,22.6,(y+73)*.5+.79,z,.91,2.31,.92)
       }
     }
     const thigh=s<0?50:51
     proxy(b,thigh,s*9,72,.1,eva?10:8.36,21.43,eva?11.7:9.37)
     proxy(b,thigh,s*9.61,53,.12,eva?8.1:5.2,8.1,eva?8:5.47)
     proxy(b,thigh+2,s*10.6,36,-1.02,eva?7.5:4.69,16.4,eva?8.31:5.91)
   }
 }
 // Resolve a brushed fringe against the local normal of the sculpt.
 // A radial head proxy cannot represent the dip just above an eyelid.
 function browContact(k,drag){
   const b=chest,d=forehead
   if(!d){collide(k,drag);return}
   const dx=curr[k]-b[44],dy=curr[k+1]-b[45],dz=curr[k+2]-b[46]
   const x=dx*b[32]+dy*b[33]+dz*b[34],y=dx*b[36]+dy*b[37]+dz*b[38]
   const z=dx*b[40]+dy*b[41]+dz*b[42]
   const u=abs(x)*8,v=(y-153)*8
   if(u>=62||v<0||v>=144||z<1.12){collide(k,drag);return}
   const i=floor(u),j=floor(v),h=j*64+i,l=u-i,m=v-j
   const a=mix(d[h],d[h+1],l),c=mix(d[h+64],d[h+65],l)
   const r=.092+.553*curr[k+3]+.267*bell(y-161,1.28)*bell(abs(x)-3.16,1.58)
   const depth=mix(a,c,m)-z
   if(depth< -1.86)return
   const nx=(x<0?-8:8)*mix(d[h]-d[h+1],d[h+64]-d[h+65],m)
   const ny=(a-c)*8,w=1+nx*nx+ny*ny
   const step=(depth+r*sqrt(w))/w
   if(step<=0)return
   for(let t=0;t<3;t++){
     curr[k+t]+=step*(b[32+t]*nx+b[36+t]*ny+b[40+t])
     if(drag)prev[k+t]+=.241*(curr[k+t]-prev[k+t])
   }
 }
 // A section of hair passing over an ear stays on the same side of
 // the finger. A radial collision at the centre of the pad could push
 // one half of a lock out through the nail. Resolve the pressure along
 // the approach direction. The same field acts on fine hairs on the GPU.
 function pressureAt(k){
   const b=chest
   const dx=curr[k]-b[44],dy=curr[k+1]-b[45],dz=curr[k+2]-b[46]
   const y=dx*b[36]+dy*b[37]+dz*b[38]
   if(y>166||y<154)return
   const x=dx*b[32]+dy*b[33]+dz*b[34]
   if(x<4.31||x>13)return
   let z=dx*b[40]+dy*b[41]+dz*b[42]
   let X=x,Z=z
   if(pads[14]>0){
     const a=pads[12],v=pads[13]
     for(let i=0;i<12;i+=4){
       const u=X-pads[i],w=Z-pads[i+2],r=y-pads[i+1],s=w*a-u*v
       const gap=u*a+w*v+pads[i+3]+.062-.237*r*r-.281*s*s
       const release=1-smooth(1.78,3.74,u*a+w*v)
       const depth=min(1.88,max(0,gap))*pads[14]*release
       X-=a*depth;Z-=v*depth
     }
   }
   // Low curvature over the upper helix, with room for the lock's
   // finite thickness. Keep a clear channel behind the ear.
   X=max(X,8.58-.059*(y-159.63)**2-.147*(Z+.403)**2)
   for(let i=0;i<3;i++)curr[k+i]+=b[32+i]*(X-x)+b[40+i]*(Z-z)
 }
 function collide(k,drag){
   let x=curr[k],y=curr[k+1],z=curr[k+2],touch=false
   const p=shells
   for(let group=0;group<2;group++){
    const row=group*1536
    let hits=candidates(row,x,y,z)
    while(hits){
     const id=31-Math.clz32(hits&-hits)
     const i=(32*group+id)*18
     hits&=hits-1
     const a=x-p[i],v=y-p[i+1],d=z-p[i+2]
     if(a*a+v*v+d*d>=p[i+6])continue
     let X=a*p[i+7]+v*p[i+8]+d*p[i+9]
     let Y=a*p[i+10]+v*p[i+11]+d*p[i+12]
     let Z=a*p[i+13]+v*p[i+14]+d*p[i+15]
     const rr=X*X*p[i+3]+Y*Y*p[i+4]+Z*Z*p[i+5]
     if(rr>=1)continue
     X*=p[i+3];Y*=p[i+4];Z*=p[i+5]
     const f=min(12,(1-rr)*.5/(.00001+X*X+Y*Y+Z*Z))
     x+=f*(X*p[i+7]+Y*p[i+10]+Z*p[i+13])
     y+=f*(X*p[i+8]+Y*p[i+11]+Z*p[i+14])
     z+=f*(X*p[i+9]+Y*p[i+12]+Z*p[i+15])
     touch=true
     // The projection can enter another shell. Requery at the
     // displaced point and continue in the original contact order.
     hits=candidates(row,x,y,z)&(-2<<id)
    }
   }
   if(garment){
     const b=chest,dx=x-b[28],dy=y-b[29],dz=z-b[30]
     const v=(dx*b[20]+dy*b[21]+dz*b[22]-106)*2
     const u=abs(dx*b[16]+dy*b[17]+dz*b[18])*4
     const depth=dx*b[24]+dy*b[25]+dz*b[26]
     const kind=family[floor(k/(4*NODES))]
     if(kind>=2 && v>=0 && v<102 && u<74){
       // Keep a lock on the side of the shoulder it came from. If a
       // head turn carries a root behind the shoulder a nearest-side
       // test can pull the entire lower length through the sleeve.
       // When the locks are unloaded they can clear the shoulder. A
       // temple section that has crossed over must be free to reach
       // the back of the garment. Base the switch on a guide, never
       // on the flyaway offsets applied to each rendered fibre.
       const airborne=pads[15]>.01
       const i=u|0,j=min(79,v|0)
       const back=airborne?+(depth<-.571):+(kind>2)
       const at=(j*75+i)*2+back
       const top=mix(garment[at],garment[at+2],u-i)
       const bottom=mix(garment[at+150],garment[at+152],u-i)
       const sign=1-2*back
       const height=.5*v+106,lip=max(height-145,0)
       let surface=sign*mix(top,bottom,min(1,v-j))-.144*lip*lip
       const outside=max(.25*u-12.61,0)
       surface=max(surface,(back?5.82:5.69)-.111*lip*lip-.27*outside*outside)
       if(pack&&back){
         // Smooth the route over the shoulder and allow the lock to
         // fall free again below the lower housing.
         const corner=max(0,.25*u-8.88)
         const rim=max(0,height-141.92),hem=max(0,122.64-height)
         surface=max(surface,20.28-.184*rim*rim-.159*hem*hem-.22*corner*corner)
       }
       const delta=max(0,surface-depth*sign+.295+.79*curr[k+3])*sign
       x+=delta*b[24];y+=delta*b[25];z+=delta*b[26]
       if(abs(delta)>.00001)touch=true
     }
   }
   if(touch&&drag){
     // Friction damps sliding relative to the moving support.
     prev[k]+=.19*(x-prev[k]);prev[k+1]+=.19*(y-prev[k+1]);prev[k+2]+=.19*(z-prev[k+2])
   }
   curr[k]=x;curr[k+1]=y;curr[k+2]=z
   if(family[floor(k/4/NODES)]===2)pressureAt(k)
 }
 // Transfer guide momentum to a sparse set of trilinear grid cells. Sample
 // it back to apply local friction even between unrelated, crossing locks.
 // The negative density gradient resists compaction without solving all pairs.
 const hash=new Float32Array(64**3*4),occupied=new Uint32Array(n*8)
 const basis=new Float32Array(n*4),density=new Float32Array(n)
 let used=0
 function interaction(b,zero){
   const X=b[20]*136+b[28],Y=b[21]*136+b[29],Z=b[22]*136+b[30]
   const cell=.409
   for(let i=0;i<used;i++){
     const k=occupied[i]
     hash[k]=hash[k+1]=hash[k+2]=hash[k+3]=0
   }
   used=0
   for(let i=0;i<n;i++){
     if(!area[i])continue
     const k=i*4,x=(curr[k]-X)*cell+32,y=(curr[k+1]-Y)*cell+32,z=(curr[k+2]-Z)*cell+32
     const a=floor(x),c=floor(y),d=floor(z)
     if(a<0||a>=63||c<0||c>=63||d<0||d>=63){basis[k]=-1;continue}
     const head=4*(a+c*64+d*4096),u=x-a,v=y-c,w=z-d
     basis[k]=head;basis[k+1]=u;basis[k+2]=v;basis[k+3]=w
     const dx=curr[k]-prev[k],dy=curr[k+1]-prev[k+1],dz=curr[k+2]-prev[k+2]
     for(let t=0;t<8;t++){
       const idx=head+4*(t&1)+128*(t&2)+4096*(t&4)
       const m=area[i]*(t&1?u:1-u)*(t&2?v:1-v)*(t&4?w:1-w)
       if(hash[idx]===0)occupied[used++]=idx
       hash[idx]+=m;hash[idx+1]+=m*dx;hash[idx+2]+=m*dy;hash[idx+3]+=m*dz
     }
   }
   for(let i=0;i<n;i++){
     const k=4*i
     if(!area[i]||basis[k]<0)continue
     const head=basis[k],u=basis[k+1],v=basis[k+2],w=basis[k+3]
     let m=0,vx=0,vy=0,vz=0,gx=0,gy=0,gz=0
     for(let t=0;t<8;t++){
       const idx=head+4*(t&1)+128*(t&2)+4096*(t&4)
       const x=t&1?u:1-u,y=t&2?v:1-v,z=t&4?w:1-w
       const r=x*y*z,d=hash[idx]
       m+=d*r;vx+=hash[idx+1]*r;vy+=hash[idx+2]*r;vz+=hash[idx+3]*r
       gx+=(t&1?1:-1)*y*z*d;gy+=(t&2?1:-1)*x*z*d;gz+=(t&4?1:-1)*x*y*d
     }
     density[i]=m
     const viscosity=(.204-.068*zero)/(m+.19)
     const pressure=max(0,m-(2.7-1.08*zero))*(.0029+.0014*zero)/(m+.01)
     prev[k]+=viscosity*(m*(curr[k]-prev[k])-vx)+pressure*gx
     prev[k+1]+=viscosity*(m*(curr[k+1]-prev[k+1])-vy)+pressure*gy
     prev[k+2]+=viscosity*(m*(curr[k+2]-prev[k+2])-vz)+pressure*gz
   }
 }
 let initialized=false,clock=0,lag=0,grab=null,gust=0,gustSign=1,gustAge=1
 // Track the pad in head coordinates, so moving the head, slowing
 // playback or steering the arm changes the contact on the same frame.
 function inHead(b,x,y,z){
   const dx=x-b[44],dy=y-b[45],dz=z-b[46]
   return [32,36,40].map(h=>dx*b[h]+dy*b[h+1]+dz*b[h+2])
 }
 function padPoint(b){
   const k=30*16
   return inHead(b,...[0,1,2].map(c=>20.55*b[k+c]+65.36*b[k+4+c]+5.77*b[k+8+c]+b[k+12+c]))
 }
 let comb=0
 function guideEar(b,settings,elapsed){
   const pass=settings.mode===0?settings.expression?.brushTime:null
   const take=(settings.mode===8||pass!=null)&&!settings.neutral
   const salute=settings.mode===2&&!settings.neutral
   const t=pass??settings.time??0
   let target=0
   pads[14]=0
   if(take||salute){
     // Allow for the chord between consecutive strand samples. Both ends
     // can clear the convex tip while the middle passes through the glove.
     for(let i=0;i<2;i++){
       const k=(30+3*i)*16
       const tip=inHead(b,...[0,1,2].map(c=>20.79*b[k+c]+(65.74-.44*i)*b[k+4+c]+(5.82-2.13*i)*b[k+8+c]+b[k+12+c]))
       pads.set(tip,4*i);pads[4*i+3]=.996+(settings.eva?.023:0)+.019*i
     }
     // The thumb brushes the outer veil about half a palm below
     // the two fingers. Keep its contact in the distal joint's frame.
     const thumb=41*16
     const tip=inHead(b,...[0,1,2].map(c=>20.58*b[thumb+c]+71.51*b[thumb+4+c]+7.44*b[thumb+8+c]+b[thumb+12+c]))
     pads.set(tip,8);pads[11]=1.214+(settings.eva?.083:0)
     // In a salute the first two fingers face the round of the temple.
     // Take pressure from their actual distance, including a posed arm.
     const angle=salute?.776:.078*pads[2]-.022
     pads[12]=cos(angle);pads[13]=sin(angle)
     if(salute)pads[14]=smooth(5.41,2.21,hypot(pads[0]-7.55,pads[1]-164.4,pads[2]-8.68))
   }
   if(take){
     const pad=padPoint(b)
     pads[14]=smooth(14.1,11.63,pad[0])*smooth(153.82,157.32,pad[1])*smooth(1.73,2.01,t)
     // As the fingertip sweeps behind the ear the captured section is
     // retained by friction until the brisk turn on the way back.
     const passed=smooth(6.48,-2.67,pad[2])
     const touch=smooth(12.82,9.96,pad[0])*smooth(155.38,160.12,pad[1])
     const pressure=passed*touch*smooth(1.86,2.17,t)
     const latch=smooth(2.84,3.23,t)
     target=mix(pressure,1,latch)*(1-smooth(5.53,6.44,t))
   }
   if(settings.tucked!=null)target=+settings.tucked
   if(grab?.draw!=null)target=grab.draw
   const rate=1-exp(-min(.075,elapsed)*(take||grab?(target>comb?24:12.9):6.24))
   comb=(!initialized||settings.reseed)?target:mix(comb,target,rate)
   if(abs(target-comb)<.00008)comb=target
 }
 // The long wavelengths travel along a lock much more slowly than the
 // local bends. Resolve them as three coupled masses below the nape.
 // The moving root supplies the boundary displacement. The restoring
 // terms scale with the weight hanging below each section. Shoulder
 // friction pulls the resting shape back towards the draped garment.
 const shapeMass=new Float32Array(6*6)
 let lastArc=0
 function propagate(b,settings,dt){
   const u=b[40]*b[16]+b[41]*b[17]+b[42]*b[18]
   const v=b[40]*b[24]+b[41]*b[25]+b[42]*b[26]
   const arc=-10.9*Math.atan2(u,v)
   if(!initialized||settings.reseed){
     lastArc=arc
     for(let j=0;j<6;j++)shapeMass.set([arc*.844074,arc*.713195,arc*.612966,0,0,0],j*6)
   }
   const n=min(9,Math.ceil(dt*120))
   const h=min(1/120,dt/max(1,n))
   for(let i=1;i<=n;i++){
     const pivot=mix(lastArc,arc,i/n)
     for(let j=0;j<6;j++){
       const m=shapeMass,k=j*6
       const x=m[k],y=m[k+1],z=m[k+2]
       const vx=m[k+3],vy=m[k+4],vz=m[k+5]
       const f=(772+209*(settings.gravity??1))/(14.1+1.21*j)
       const drag=2.63+.27*(j%3)+(settings.eva?.41:0)
       const a=f*(3.49*(pivot-x)+1.92*(y-x)-.347*x)-drag*vx
       const b=f*(1.92*(x-y)+.899*(z-y)-.226*y)-drag*vy
       const c=f*(.899*(y-z)-.147*z)-drag*vz
       m[k]+=h*(m[k+3]=vx+a*h)
       m[k+1]+=h*(m[k+4]=vy+b*h)
       m[k+2]+=h*(m[k+5]=vz+c*h)
     }
   }
   lastArc=arc
 }
 function lowMode(g,y,relax){
   const front=family[g]===2
   const k=((g%3)+(family[g]===4?3:0))*6
   const m=shapeMass
   const mid=mix(m[k],m[k+1],smooth(147.,129.,y))
   const dist=smooth(146.,112.,y)
   const through=mix(mid,m[k+2],smooth(134.,112.,y))
   const dx=through*(.776+.228*dist)+.817*dist*(m[k+2]-m[k])
   const sweep=(1-relax)*smooth(161,123,y)
   const strength=(front?-.523+.414*comb:family[g]===3?1.097:1.46)*(.797+.318*links[g*4+2]+.078*cos(g*1.82))
   return strength*dx*sweep
 }
 function goalsFor(b,eva,curve){
   const relax=unweight
   pads[15]=relax
   for(let i=0;i<n;i++){
     let k=i*4,y=curve[k+1],side=i<n/2?-1:1
     let x=curve[k],z=curve[k+2],back=z<0
     if(comb>0&&family[floor(i/NODES)]===2){
       const layer=floor(i/NODES)%3
       const offset=.063*sin(floor(i/NODES)*.81)+.043*(layer-1.)
       const s=max(0,min(1,comb+offset*4*comb*(1.-comb)))*(1.-relax*smooth(158,141,rest[k+1]))
       const raise=sin(PI*s)*smooth(167.27,162.29,y)*smooth(148.42,158.33,y)
       x=mix(x,slipped[k],s)+1.056*raise
       y=mix(y,slipped[k+1],s)+.821*raise
       z=mix(z,slipped[k+2],s)
       back=z<0
     }
     if(eva){
       const shoulder=smooth(154,144,y)
       const rear=family[floor(i/NODES)]>2
       // Vary the route across the pack. The lowest layer clears its
       // top edge first and the outermost layer settles onto that curve.
       const outer=1.-.5*(floor(i/NODES)%3)
       x+=shoulder*.69*min(1,abs(x)*.12)*side
       z+=rear?-(8.46+.74*outer)*smooth(154.6+1.42*outer,142.81,y):shoulder*(2.77-1.41*smooth(143,130,y))
     }
     // Only the combed section follows the skull. In zero g the free
     // section is allowed to leave the moving body altogether.
     let w=family[floor(i/NODES)]<2?0:smooth(159,139,mix(y,rest[k+1],relax*.478))
     if(w>0.){
       const d=lowMode(floor(i/NODES),y,relax)
       x+=d
       y+=d*d*.009
       z+=d*d*(back?-.006:.008)
     }
     for(let c=0;c<3;c++){
       let h=32+c,r=16+c
       aim[k+c]=mix(x*b[h]+y*b[h+4]+z*b[h+8]+b[h+12],x*b[r]+y*b[r+4]+z*b[r+8]+b[r+12],w)
     }
     aim[k+3]=rest[k+3]
   }
 }
 // A pinch takes one small section. Separate face-framing locks
 // slide past the long lengths, even when they overlap in projection.
 const held=new Float32Array(GUIDES),stretchLoad=new Float32Array(n)
 function grabAt(index,point){
   const parent=floor(index/NODES),section=floor(parent/3)
   const anchor=curr.slice(index*4,index*4+3)
   const selection=[]
   const light=family[parent]<2||(family[parent]===2&&layers[parent*4]<.67)
   const radius=light?1.38:2.18
   const anchors=[]
   for(let g=0;g<GUIDES;g++){
     let best=Infinity,nearest=-1
     for(let j=pin[g];j<NODES;j++){
       const k=4*(g*NODES+j),d=(anchor[0]-curr[k])**2+(anchor[1]-curr[k+1])**2+(anchor[2]-curr[k+2])**2
       if(d<best){best=d;nearest=k}
     }
     const same=floor(g/3)===section
     // Do not pinch the heavy shoulder section through a fine wisp.
     // Their paths can touch without sharing a root or a resting length.
     if(!same&&(light||family[g]!==family[parent]))continue
     const select=radius*(same?1.146:.761)
     if(g!==parent&&best>=select*select)continue
     const x=g===parent?0:best/(select*select)
     const weight=(1.-x)**2*exp(-1.83*x)*(same?1.:.564)
     if(weight<(same?.055:.148))continue
     // A finite contact patch, measured along the current arc in cm.
     const root=g*NODES+pin[g]
     const span=nearest/4
     anchors.push([g,weight,span])
     for(let dj=-2;dj<=2;dj++){
       const i=span+dj,k=i*4
       if(i<root||i>=(g+1)*NODES)continue
       let u=0
       for(let m=min(i,span)+1;m<=max(i,span);m++)u+=length[m]
       const gain=weight*exp(-u*u/(light?.901:2.885))
       if(gain>.009)selection.push([k,gain,curr[k],curr[k+1],curr[k+2]])
     }
   }
   const underFinger=family[parent]===2&&rest[4*index+1]>147
   grab={selection,anchors,origin:point.slice(),point:point.slice(),underFinger,tucked:comb>.5}
 }
 // Ease the rest-shape force as the fingers move. Keep the combed
 // root while the unsupported length swings from the held section.
 function distributeLoad(dt){
   let active=0
   if(grab){
     const a=grab.origin,b=grab.point
     active=smooth(.19,4.47,hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]))
     if(grab.draw!=null)active*=1.-.771*abs(grab.draw-(grab.tucked?1:0))
   }
   // A released hank stays out of the neighbouring brush for a beat.
   // Recover the combed curvature as it falls back into the other layers.
   const relax=exp(-dt*1.671)
   for(let g=0;g<GUIDES;g++){
     if(held[g]<.0005)continue
     let peak=held[g]*relax
     const start=g*NODES+pin[g],last=(g+1)*NODES
     if(peak<.0005){
       peak=0;stretchLoad.fill(0,start,last)
     }else for(let i=start;i<last;i++)stretchLoad[i]*=relax
     held[g]=peak
   }
   if(active>.001)for(let [g,weight,span] of grab.anchors){
     const strength=active*smooth(.021,.547,weight)
     held[g]=max(held[g],strength)
     const start=g*NODES+pin[g],last=(g+1)*NODES
     for(let i=start;i<last;i++){
       const h=smooth(start-1,max(start+1,start+.593*(span-start)),i)
       stretchLoad[i]=max(stretchLoad[i],strength*h)
     }
   }
 }
 function move(p){
   if(!grab)return
   grab.point=p
   if(!grab.underFinger||!chest)return
   // Resolve the pull in the head frame. A backwards stroke near the
   // temple seats the lock. Pulling forward lifts it back over the rim.
   const project=i=>(p[0]-grab.origin[0])*chest[i]+(p[1]-grab.origin[1])*chest[i+1]+(p[2]-grab.origin[2])*chest[i+2]
   const travel=-project(40)+.57*project(32)
   const lift=project(36)
   const sign=grab.tucked?-1:1
   const pass=travel*sign+.16*max(-2,min(3,lift))
   if(pass>1.1||grab.draw!=null){
     // An outward pull that keeps going past the ear lifts the
     // section free. A short stroke sweeping behind it leaves it seated.
     const side=abs(project(32))
     const u=smooth(1.14,5.79,pass)
     const reach=1-smooth(4.68,9.13,side)
     grab.draw=grab.tucked?1-u:u*reach
   }
 }
 function release(){
   const result=grab?.draw==null||(grab.draw>.5)===grab.tucked?null:grab.draw>.5
   grab=null
   return result
 }
 // Fixed 120 Hz Verlet integration with bending, stretch and contact
 // projections. Only the roots are kinematic. The free lengths carry
 // momentum in world space rather than replaying a waving animation.
 function tick(dt,settings,fraction){
   clock+=dt
   distributeLoad(dt)
   const zero=unweight,breeze=settings.wind??.13
   const gravity=settings.mode===4?0:(settings.gravity??1)*(1.-unweight)
   // This pressure front has a short rise and a longer wake. Translate
   // it across the local gust direction so the leeward side reacts last.
   gustAge+=dt
   const ambient=539*(breeze*(.75+.18*sin(clock*2.1)+.09*sin(clock*3.8))+(settings.air||0))
   const damp=exp(-dt*(4.51-3.22*zero))
   interaction(chest,zero)
   for(let g=0;g<GUIDES;g++){
     const start=g*NODES,noise=sin(clock*2.13+g*.135),drift=sin(clock*1.45+g*.106)
     const side=g<96?-1:1
     const arrival=.049+.044*side*gustSign+.016*noise
     const t=gustAge-arrival
     const pressure=gust*smooth(0,.107,t)*(1.-smooth(.117,.623,t))
     const wind=ambient+pressure*gustSign*(1622-911*zero)
     const shelter=wind*side<0?.259+.07*noise:0
     const speed=wind*(.94+.123*noise+.083*sin(g*.74))
     const drag=.206*zero*(1.-zero)
     for(let j=0;j<NODES;j++){
       const i=start+j,k=i*4,w=mix(free[i],mobility[i],zero)
       const load=stretchLoad[i]
       const transport=(1.-w*(.91+.089*zero))*(1.-.936*load)
       // Air acts mainly perpendicular to a lock. Suppress drag on a
       // section already aligned with the breeze. The inner sections
       // are further sheltered by the local volume of surrounding hair.
       const prior=j===0?k+4:k-4
       const ux=curr[k]-curr[prior],uy=curr[k+1]-curr[prior+1],uz=curr[k+2]-curr[prior+2]
       const d=1/max(.001,ux*ux+uy*uy+uz*uz)
       const shade=(1-shelter*w)/(1+.059*density[i])
       const air=speed*w*shade
       const crossWind=air*(1.-.531*ux*ux*d)
       const accel=abs(air)*(.207+.069*drift)-.361*air*ux*uy*d-981*w*gravity
       const stiff=(28-26.28*zero+(473-363*zero)*(1-w)**2)*(1.-.984*load)
       // Extra air resistance as the broad side of a lock opens.
       // Use the velocity relative to the neighbouring root motion.
       const dvx=curr[k]-prev[k],dvy=curr[k+1]-prev[k+1],dvz=curr[k+2]-prev[k+2]
       const rate=damp/(1+drag*w*sqrt(dvx*dvx+dvy*dvy+dvz*dvz))
       for(let c=0;c<3;c++){
         const h=k+c,move=(aim[h]-goal[h])*fraction
         goal[h]+=move
         if(j<pin[g]){prev[h]=curr[h]=goal[h];continue}
         const x=curr[h]+transport*move
         const force=c===0?crossWind:c===1?accel:air*(.061+.101*drift-.371*ux*uz*d)
         const cap=2.15-1.653*load
         const v=min(cap,max(-cap,(curr[h]-prev[h])*rate*(1.-.017*load)))
         prev[h]=x
         curr[h]=x+v+(stiff*(goal[h]-x)+force)*dt*dt
       }
     }
   }
   // Cohesion is lost as the layers separate during a drag.
   for(let e=0;e<neighbours.length;e+=3){
     let left=neighbours[e],right=neighbours[e+1]
     for(let j=max(pin[left],pin[right]);j<NODES;j++){
       const k=(left*NODES+j)*4,l=(right*NODES+j)*4
       const dx=curr[l]-goal[l]-curr[k]+goal[k]
       const dy=curr[l+1]-goal[l+1]-curr[k+1]+goal[k+1]
       const dz=curr[l+2]-goal[l+2]-curr[k+2]+goal[k+2]
       const slip=max(stretchLoad[k/4],stretchLoad[l/4])
       const w=neighbours[e+2]*(1.-.949*slip)*(1+.31*zero)/(1+.38*(dx*dx+dy*dy+dz*dz))
       curr[k]+=w*dx;curr[k+1]+=w*dy;curr[k+2]+=w*dz
       curr[l]-=w*dx;curr[l+1]-=w*dy;curr[l+2]-=w*dz
     }
   }
   for(let pass=0;pass<4;pass++){
     if(grab)for(const a of grab.selection){
       for(let c=0;c<3;c++){
         let k=a[0]+c,d=grab.point[c]-grab.origin[c]+a[c+2]-curr[k]
         curr[k]+=min(.57,max(-.57,d*(grab.draw==null?.298:.298-.221*abs(grab.draw-(grab.tucked?1:0)))*a[1]))
       }
     }
     for(let g=0;g<GUIDES;g++){
       const first=g*NODES+pin[g],end=(g+1)*NODES
       for(let l=first;l<end;l++){
         const i=pass%2===0?l:end+first-1-l,k=4*i
         let x=curr[k]-curr[k-4],y=curr[k+1]-curr[k-3],z=curr[k+2]-curr[k-2]
         let stretch=1-length[i]/sqrt(x*x+y*y+z*z+1e-9)
         const shape=mix(earthShape[i],floatShape[i],zero)*(1-.978*stretchLoad[i])
         const r=i===first?1:.56
         x=x*stretch+shape*(x-(goal[k]-goal[k-4]))
         y=y*stretch+shape*(y-(goal[k+1]-goal[k-3]))
         z=z*stretch+shape*(z-(goal[k+2]-goal[k-2]))
         curr[k]-=x*r;curr[k+1]-=y*r;curr[k+2]-=z*r
         if(i>first){curr[k-4]+=x*(1-r);curr[k-3]+=y*(1-r);curr[k-2]+=z*(1-r)}
         // A curvature constraint resists kinks but permits the lock to
         // swing as a whole. Preserve the authored curl in the moving frame.
         if(i+1<end&&pass%2===0){
           const bend=((.169-.047*zero)+.082*(1-free[i]))*(1.-.677*stretchLoad[i])
           for(let c=k;c<=k+2;c++){
             const delta=bend*((curr[c-4]-goal[c-4])+curr[c+4]-goal[c+4]-2*(curr[c]-goal[c]))
             curr[c]+=delta
             if(i>first)curr[c-4]-=delta*.5
             curr[c+4]-=delta*.5
           }
         }
         // While a section is being held, distribute the turn over the
         // contact patch. Compare unit tangents so that the shorter
         // samples near the temple have the same bend radius as the tips.
         if(i+1<end && stretchLoad[i]>.061){
           const ax=curr[k]-curr[k-4],ay=curr[k+1]-curr[k-3],az=curr[k+2]-curr[k-2]
           const bx=curr[k+4]-curr[k],by=curr[k+5]-curr[k+1],bz=curr[k+6]-curr[k+2]
           const a=1/sqrt(ax*ax+ay*ay+az*az+1e-6),b=1/sqrt(bx*bx+by*by+bz*bz+1e-6)
           const dx=bx*b-ax*a,dy=by*b-ay*a,dz=bz*b-az*a
           const arc=sqrt(dx*dx+dy*dy+dz*dz+1e-5)
           const limit=min(.365,.051+.073*(length[i]+length[i+1]))
           const force=stretchLoad[i]*(.074+.697*max(0,1.-limit/arc))/(a+b)
           const back=i===first?0:.32
           curr[k]+=force*dx;curr[k+1]+=force*dy;curr[k+2]+=force*dz
           curr[k-4]-=force*dx*back;curr[k-3]-=force*dy*back;curr[k-2]-=force*dz*back
           curr[k+4]-=force*dx*.32;curr[k+5]-=force*dy*.32;curr[k+6]-=force*dz*.32
         }
         if(family[g]===0){if(pass!==2)browContact(k,false)}
         else if(pass===1)collide(k,false)
       }
     }
   }
   // One final follow-the-leader sweep makes each segment inextensible.
   // Propagate part of the child's displacement into its parent's velocity
   // (Damped FTL). In contact, reproject onto the local length sphere.
   for(let g=0;g<GUIDES;g++){
     const first=g*NODES+pin[g],end=(g+1)*NODES
     for(let i=first;i<end;i++){
       const k=i*4
       let x=curr[k]-curr[k-4],y=curr[k+1]-curr[k-3],z=curr[k+2]-curr[k-2]
       const r=length[i]/sqrt(x*x+y*y+z*z+1e-11)-1
       x*=r;y*=r;z*=r
       curr[k]+=x;curr[k+1]+=y;curr[k+2]+=z
       if(i>first){
         prev[k-4]+=x*.43;prev[k-3]+=y*.43;prev[k-2]+=z*.43
       }
       {
         const a=curr[k],b=curr[k+1],c=curr[k+2]
         if(family[g]===0)browContact(k,true)
         else collide(k,true)
         if(a!==curr[k]||b!==curr[k+1]||c!==curr[k+2]){
           x=curr[k]-curr[k-4];y=curr[k+1]-curr[k-3];z=curr[k+2]-curr[k-2]
           const t=length[i]/sqrt(x*x+y*y+z*z+1e-11)-1
           curr[k]+=x*t;curr[k+1]+=y*t;curr[k+2]+=z*t
         }
       }
     }
   }
 }
 // Parallel transport a material axis along each rod. A fixed world-space
 // cross product can flip every strand when a lock turns during a roll.
 function frames(b){
   for(let g=0;g<GUIDES;g++){
     const start=g*NODES,end=start+NODES
     let rx=b[40],ry=b[41],rz=b[42],u=b[32],v=b[33],w=b[34]
     const side=g<96?-1:1
     u*=side;v*=side;w*=side
     for(let i=start;i<end;i++){
       const k=4*i,l=max(k-4,4*start),r=min(k+4,4*(end-1))
       let x=curr[r]-curr[l],y=curr[r+1]-curr[l+1],z=curr[r+2]-curr[l+2]
       const d=1/sqrt(x*x+y*y+z*z+1e-14)
       x*=d;y*=d;z*=d
       const dot=rx*x+ry*y+rz*z
       const f=dot/max(.0001,1+x*u+y*v+z*w)
       rx-=f*(x+u);ry-=f*(y+v);rz-=f*(z+w)
       const h=1/sqrt(rx*rx+ry*ry+rz*rz+1e-14)
       rx*=h;ry*=h;rz*=h
       frame[k]=rx;frame[k+1]=ry;frame[k+2]=rz;frame[k+3]=density[i]
       u=x;v=y;w=z
     }
   }
 }
 function advance(b,elapsed,settings,drape){
   guideEar(b,settings,elapsed)
   propagate(b,settings,elapsed)
   const lift=settings.mode===4?1:1-smooth(.01,.49,settings.gravity??1)
   goalsFor(b,settings.eva,uncoil(lift,min(elapsed,.0667),!initialized||settings.reseed))
   colliders(b,settings.eva,drape)
   if(!initialized||settings.reseed){
     initialized=true;settings.reseed=false
     if(settings.reelStart!=null)clock=settings.reelStart
     goal.set(aim);curr.set(goal);prev.set(goal);gust=0;lag=0;grab=null
     held.fill(0);stretchLoad.fill(0)
     for(let i=0;i<8;i++)tick(1/120,settings,1)
   }
   lag=min(.0667,lag+elapsed)
   let steps=floor(lag*120+1e-6)
   while(steps>0){tick(1/120,settings,1/steps);lag-=1/120;steps--}
   frames(b)
   return curr
 }
 function brush(index,velocity){
   const k=index*4
   for(let i=0;i<n;i++){
     if(i%NODES<6)continue
     const q=i*4,rr=(curr[k]-curr[q])**2+(curr[k+1]-curr[q+1])**2+(curr[k+2]-curr[q+2])**2
     if(rr>23)continue
     const pressure=exp(-rr/6.4)*.209
     for(let c=0;c<3;c++)prev[q+c]-=max(-.215,min(.215,velocity[c]*pressure))
   }
 }
 return {advance,grabAt,brush,move,release,
   get tuck(){return comb},blow:(side=1)=>{gust=abs(side);gustSign=side<0?-1:1;gustAge=0},positions:curr,buffer,rest,length,pin,family}
}
