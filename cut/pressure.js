// ORBITAL 09 · An unhelmeted mobility suit. Parts are drafted in the
// coordinates of the flight suit so every pose sees the same armature.
// The restraint bands confine the larger folds to the flexible inserts.
function makePressure({surface,seam,strip,boundPanel,anchor,fitHeight,fasten,zipper,instrument}){
 const knit=16,paint=17,shell=18,metal=19,mould=20,mesh=21
 const graphite=[.078,.11,.132],under=[.137,.172,.193],base=[.257,.307,.333],smoke=[.443,.482,.478],
       tape=[.661,.691,.676],quartz=[.826,.842,.804],milk=[.901,.899,.849],dove=[.714,.737,.728],
       titanium=[.391,.438,.457],bronze=[.725,.51,.308],night=[.023,.039,.051],edge=[.044,.065,.079],
       ocean=[.039,.223,.253],signal=[.915,.217,.059],red=[.531,.104,.041],aqua=[.064,.932,1]
 function ease(s,x,z,h,u){
   const q=TAU*u,y=h+.54*s*sin(q*3)+.24*sin(q*6-.48*h)
   const gusset=smooth(13,23,h)*smooth(88,73,h)
   const medial=smooth(0,4.28,x)
   const bag=.79+.45*G(h-41,24)+.22*G(h-64,11)+.246*G(h-94,6.4)-.203*G(h-71.2,10.1)*smooth(58.,63.,h)
   const knee=.164*G(h-41.1,4.3)*sin(2.43*y-.4*sin(3*q))+.108*G(h-52.9,4.9)*sin(2.33*y+3*q)
   const shin=.061*sin(y*1.66+cos(4*q+1.26))+.136*sin(y*1.26+.2*x)*G(h-23,4)
   const leg=bag+(knee+shin)*gusset*(1.-.94*G(h-46.94,5.17))
   const belt=G(h-103,7.8)
   const front=smooth(-1.3,6.8,z)
   const side=G(x-11.,3.9)
   const hardshell=smooth(115.3,123.1,h)*smooth(145,136.2,h)
   const waist=G(h-110,7.52)
   const bellow=waist*(.124*sin(2.69*h-.87*x+1.12*sin(.7*z))+.043*sin(y*4.15-.56*z))
   const upper=1.25+.36*belt+.49*waist+bellow+.29*hardshell+.167*side
   const back=(1-front)*G(x,4.12)*(.82*G(h-90.,9.)+.64*G(h-127,13.86))
   const bridge=front*(1.971*G(x,6.23)*G(h-126.89,7.28)+1.01*G(x-6.29,7.71)*G(h-119.07,4.61)
                     -1.21*G(x-7.04,5.57)*G(h-125.62,6.11)-.522*G(x,2.37)*G(h-121.19,3.27))
   const fade=smooth(79,92,h)
   const w=mix(leg,upper,fade)*medial
   const fit=mix(.71,1,smooth(16,23,h))
   return [w*fit,mix(leg,upper,fade)*fit*(1.-.71*front*G(h-83.61,8.11))+bridge+back]
 }
 // The foundation shows through at the inseam. Keep the inner legs
 // in ivory ripstop, with a graphite knee insert and boot lining.
 function lining(u,t){
   const h=t<=202/376?7+75*t*376/202:82+63.18*(t*376-202)/174
   const v=smooth(51,55.5,h)*smooth(102.8,101.46,h)
   return base.map((c,i)=>mix(c,.979*quartz[i],v))
 }
 function armEase(s,h,u){
   const a=TAU*u
   const skew=1.79*sin(a+.49*s)+.571*cos(3*a+.6*h)+.31*sin(.48*h+a)
   const forearm=.89+.391*G(h-96,9.16)
   const upper=.943+.14*G(h-124.6,8.17)
   const joint=G(h-105.3,7.96)
   const folds=.143*sin(2.92*h+skew)+.042*sin(4.5*h+skew*2.06)
   const gathers=.045*sin(1.974*h+.861*skew)*G(h-120.9,9.2)
   const unpinch=.52*G(h-105.4,3.14)
   const inside=smooth(.1,-.96,sin(a))*G(h-118.8,6.63)
   return mix(forearm,upper,smooth(99,115,h))-unpinch-.64*inside+joint*(1.-1.91*unpinch)*folds+gathers
 }
 // All decorative piping is carried by the same parametric patch as
 // its attachment seam. A second line of thread follows a folded edge.
 const welts=(fn,v,r,c,mat=mould,n=72)=>seam(t=>fn(t,v,r*.81),r,c,mat,n,7)
 const sides=(fn,d,r,c,mat=mesh,n=64)=>{
   for(let i of [0,1])seam(t=>fn(i,t,d),r,c,mat,n,7)
 }
 function rail(fn,length,r,c,mat=metal,steps=41){
   // Roll the ends back over the tangent of the moving rail. Separate
   // end studs would shear off the band under forearm twist.
   const a=fn(0),b=fn(1)
   const cap=min(.24,r/max(.001,hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])))
   const turn=4,total=steps+2*turn
   const dist=t=>min(t,1-t)*total
   const phi=t=>min(dist(t)/turn,1)*PI*.5
   const travel=t=>{
     const s=t*total
     if(s<turn)return cap*(1-cos(phi(t)))
     if(s>total-turn)return 1-cap*(1-cos(phi(t)))
     return mix(cap,1-cap,(s-turn)/steps)
   }
   seam(t=>fn(travel(t)),t=>max(.003,r*sin(phi(t))),c,mat,total,8)
 }
 // Laminate, multi-row hem and enamelled radial fastener.
 function snap(evalAt,u,t,du,dt,d=.1,accent=bronze){
   // Rotate the ring in patch coordinates, with a returned lip.
   for(const [r,z,col,mat] of [[1,.034,edge,mould],[.821,.08,titanium,metal],[.52,.106,graphite,metal],[.263,.13,accent,metal]]){
     grid(22,4,(a,v)=>evalAt(u+sin(TAU*a)*du*r*v,t+cos(TAU*a)*dt*r*v,d+z+.025*(1-v*v)).slice(0,3),
       col,mat,true,k=>V[k]*V[k+4]+(V[k+2]+1)*V[k+6],'start')
   }
 }
 function panels(s,P){
   // Wrap the rib cage with an off-axis floating yoke. It opens up at
   // the armhole and returns into the two long rear pack straps.
   const lo=u=>116.67+2.9*sin(PI*u)**2+1.61*G(u-.36,.197)-1.74*G(u-.764,.109)
   const torso=(u,t,d=0)=>{
     let v=.003+.994*u
     return P(v,mix(lo(v),144.19,t),.129+d)
   }
   boundPanel(torso,quartz,knit,158,74,.153,41.7,26.8)
   for(let [a,w,c,mat] of [[.0,.14,edge,mould],[.021,.092,titanium,metal],[.039,.047,tape,knit]])
     seam(t=>torso(t,a,.097),w,c,mat,152)
   // The leading edge takes loads from the neck ring round to the belt.
   const arc=(u,t,d=0)=>{
     const v=.012+u*(.34+.042*G(t-.235,.318)-.131*smooth(.476,1,t))
     const h=mix(lo(v)+1.54+.49*cos(PI*u),143.01-.94*u,t)
     return P(v,h,.312+d+.132*sin(PI*t)*sin(PI*u))
   }
   boundPanel(arc,milk,shell,68,65,.168,16.84,23.7)
   seam(t=>arc(0,t,.053),.08,titanium,metal,63)
   welts(arc,.0,.106,under)
   const shoulder=(u,t,d=0)=>{
     const v=.251+.112*u+.176*(1.-t)-.043*sin(t*PI)
     const h=121.86+1.39*u+t*(21.04-.61*u)
     return P(v,h,.57+d)
   }
   boundPanel(shoulder,under,mesh,22,53,.151,4.67,21.23)
   sides(shoulder,.072,.081,graphite,mould)
   for(let i of [0,1])seam(t=>shoulder(.19+i*.59,t,.136),.042,smoke,knit)
   // Folded apron, breathing slots and reflective shoulder stripes.
   const inset=(u,t,d=0)=>arc(.089+.654*u,.027+.068*t+.018*(u-.5)**2,.189+d)
   strip(inset,tape,mould,43,13,.062)
   for(let j=0;j<10;j++)
     rail(t=>inset(.048+j*.093+.029*t,.134+.719*t,.064),1,.073,under,mould,9)
   const piping=(u,t,d=0)=>arc(.114+u*.757,.829+.051*t+.021*sin(PI*u),.227+d)
   boundPanel(piping,s<0?signal:tape,s<0?paint:knit,46,9,.084,11.1,1.4)
   welts(piping,.041,.061,smoke)
   // A small floating instrument pad. The type and divisions come from
   // the same locally drawn decal atlas as the cockpit forearm screen.
   const badge=(u,t,d=0)=>arc(.11+u*.618,.625+t*.123-.031*u,.303+d)
   boundPanel(badge,night,mould,39,12,.046,8.41,2.96)
   sides(badge,.048,.056,titanium,metal,14)
   for(let i of [0,1])welts(badge,i,.069,titanium,metal,39)
   const label=(u,t,d=0)=>badge(.034+u*.926,.079+t*.837,.086+d)
   grid(42,14,(u,t)=>{
     const p=label(u,t)
     const x=s<0?1-u:u
     return s<0?[...p.slice(0,3),(112+818*x)/2048,(749-255*t)/1600]
       :[...p.slice(0,3),(19+992*x)/2048,(372-358*t)/1600]
   },milk,26,false,s)
   // Small flush locks, outboard of the zip.
   for(let u of [.071,.87])snap(arc,u,.336,.019,.015,.261)
   // Woven lower torso with lapped flanks, ribbed expansion panels
   // and a double-row zip under the outer fly.
   const vent=(u,t,d=0)=>{
     const v=.028+.956*u
     const high=lo(v)-.02
     return P(v,mix(102.31+.68*cos(2*PI*v),high,t),.072+d)
   }
   boundPanel(vent,graphite,mesh,153,54,.072,39.2,16.28)
   for(let i=0;i<5;i++){
     const rib=(u,t,d=0)=>vent(u,.11+.171*i+.073*t+.122*sin(PI*u)**3*(1-i*.13),.132+d)
     boundPanel(rib,under,knit,98,8,.137,40.12,1.2)
     seam(u=>rib(u,.23,.138),.037,smoke,knit,99)
   }
   const strap=(u,t,d=0)=>P(.276+u*.061+.127*t+.018*sin(t*PI),100.+t*23.61,.501+d)
   boundPanel(strap,quartz,knit,13,71,.143,2.66,24.33)
   sides(strap,.039,.057,under)
   for(let i=0;i<2;i++)seam(t=>strap(.184+.632*i,t,.146),.034,titanium,metal,52)
   // A swept waistband carries the lower ends of the shoulder
   // restraints. The keepers fold under both edges of the webbing.
   const waist=u=>98.457+1.67*sin(PI*u)**2+.556*u
   const belt=(u,t,d=0)=>{
     let height=4.727-.414*sin(TAU*u)
     return P(u,waist(u)+height*t,.226+d)
   }
   boundPanel(belt,graphite,mesh,161,25,.139,51.,4.76)
   for(let i of [.041,.102,.837,.938])welts(belt,i,.112,i<.1||i>.91?edge:smoke,i<.1||i>.91?mould:metal,151)
   for(let j=0;j<5;j++){
     const x=[.19,.364,.559,.754,.877][j]
     const loop=(u,t,d=0)=>{
       const edge=smooth(0,.184,t)*smooth(1,.815,t)
       const y=-.052+1.102*t-.017*sin(TAU*t)
       const v=x+.047*u+.018*(1.-t)
       return belt(v,y,mix(-.183,.21,edge)+d)
     }
     boundPanel(loop,j===1&&s<0?signal:under,knit,14,31,.118,2.48,5.27)
     for(let t of [.17,.219,.812])seam(u=>loop(.031+.938*u,t,.093),.037,t<.19?graphite:smoke,mesh,20)
   }
   // One uninterrupted cut from the knee past the greater trochanter
   // to the waist. Keep the colour and the longitudinal weave continuous
   // over the seat and across the lower abdomen.
   const thigh=(u,t,d=0)=>{
     const low=.133+.053*sin(1.31*PI*t)-.054*smooth(.437,1,t)
     const high=.769+.124*smooth(.493,1,t)+.037*sin(PI*t)
     const v=mix(low,high,u)
     const bottom=54.514-1.63*sin(2*PI*v)+1.138*cos(PI*u)
     const top=waist(v)+.55
     return P(v,mix(bottom,top,t),.069+d)
   }
   boundPanel(thigh,quartz,knit,125,144,.062,35.49,45.12)
   sides(thigh,.064,.058,smoke,knit,134)
   welts(thigh,.004,.107,graphite,mould,131)
   welts(thigh,.026,.055,titanium,knit,131)
   // A restraint follows the outside of the joint. The graphite edge
   // narrows under the travel of the wrist and opens behind the pocket.
   const tapeAt=t=>.553+.128*sin(PI*t)-.211*smooth(.448,.996,t)
   const ribbon=(u,t,d=0)=>thigh(tapeAt(t)+u*(.081+.084*t*t+.041*sin(PI*t)),t,.118+d)
   boundPanel(ribbon,under,mesh,17,137,.067,3.31,46.66)
   sides(ribbon,.031,.057,titanium,knit,134)
   const stripe=(u,t,d=0)=>ribbon(.227+.261*u,.016+.971*t,.069+d)
   strip(stripe,s<0?signal:dove,paint,6,126,.033)
   // An internal reinforcement returns into the pack harness. A
   // second, shorter dart sits below the far end of the belt.
   for(let k of [0,1]){
     const dart=(u,t,d=0)=>{
       const y=.791+.112*t+.155*u-.063*u*t+.023*sin(PI*t)
       const l=tapeAt(y)+.081+.084*y*y+.041*sin(PI*y)
       return thigh(mix(l+.004,.994,t),y,.081+d)
     }
     seam(t=>dart(.438*k,t,.028),.036,k?smoke:tape,knit,74)
   }
   // The pocket is cut on a bias with the zipper on a separate
   // welt. Carry the long fold down to the reinforced outer corner.
   const pocket=(u,t,d=0)=>{
     const x=2*u-1,y=2*t-1
     const h=.395+.142*y*(1.-.061*x**8)+.039*x
     const v=tapeAt(h)-.277+.146*x*(1.-.057*y**8)-.018*y
     return thigh(v,h,.127+d)
   }
   boundPanel(pocket,dove,knit,41,51,.219,9.96,12.33)
   sides(pocket,.043,.067,smoke,mould,47)
   for(let i of [.017,.978])welts(pocket,i,.069,smoke,mould,52)
   const zip=(u,t,d=0)=>pocket(.067+.865*u,.813+.092*t,.219+d)
   strip(zip,graphite,mould,44,9,.052)
   for(let k of [.061,.94])seam(t=>zip(t,k,.056),.051,tape,knit,46)
   for(let i=0;i<32;i++)seam(t=>zip(.023+.03*i,.27+.46*t,.063),.046,titanium,metal,6)
   for(let j=0;j<2;j++)strip((u,t,d)=>pocket(.113+.789*u,.137+.041*t+.067*j,.223+d),j?under:s<0?signal:bronze,paint,32,5,.031)
   // An inset slider and low keeper at the outside end of the pocket.
   const pull=(u,t,d=0)=>pocket(.791+.071*u+.051*t,.613+.241*t,.251+d)
   strip(pull,graphite,mould,9,21,.064)
   for(let i of [0,1])seam(t=>pull(i,t,.038),.039,titanium,metal,21)
   seam(t=>pull(t,.095,.057),.041,s<0?signal:bronze,paint,9)
   const runner=(u,t,d=0)=>zip(.872+.119*u,-.014+1.057*t,.063+d)
   strip(runner,smoke,metal,12,9,.092)
   seam(t=>runner(.133+.724*t,.483,.079),.087,graphite,mould,13)
   // Lower leg with contracting insert behind the patella. Offset the
   // hard rails from the popliteal crease to let the knee close.
   const hinge=(u,t,d=0)=>P(.02+.955*u,39.74+14.67*t+1.16*cos(TAU*u),.048+d)
   boundPanel(hinge,under,mesh,116,66,.069,29.,14.67)
   for(let i=0;i<6;i++){
     const rib=(u,t,d=0)=>hinge(.664+.237*u,.16+.115*i+.066*t+.075*sin(PI*u),.065+d)
     strip(rib,graphite,mould,32,9,.016)
   }
   // Segmented over-knee shells. The load-spreading surround is
   // broadest over the patella, with soft ribs below the lower lip.
   const pad=(u,t,d=0)=>{
     const x=2*u-1,y=2*t-1
     const a=.241+.162*x*(1-.204*y*y)+.041*y
     const h=.486+.408*y*(1-.146*x**4)-.036*(x*x-.5)
     return hinge(a,h,.117+d)
   }
   boundPanel(pad,graphite,mould,57,58,.116,10.98,12.22)
   sides((u,t,d)=>pad(.017+.966*u,.037+.916*t,d),.048,.057,titanium,metal,48)
   const shellTop=(u,t,d=0)=>{
     const a=2*u-1
     const y=mix(.347+.112*abs(a)**1.81,.974-.041*a*a,t)
     return pad(.073+.848*u,y,.128+d)
   }
   boundPanel(shellTop,tape,shell,48,42,.281,9.27,7.12)
   for(let i of [0,1])welts(shellTop,i,.091,i?smoke:edge,mould,54)
   const plate=(u,t,d=0)=>shellTop(.062+.881*u,.096+.795*t,.029+.281*(sin(PI*(.062+.881*u))**.38*sin(PI*(.096+.795*t))**.25)+d)
   boundPanel(plate,quartz,knit,42,28,.047,8.61,5.12)
   for(let j of [0,1]){
     const ridge=(u,t,d=0)=>{
       const a=.176+.134*j
       return pad(.163+.673*u,a+.048*t+.071*(2*u-1)**2,.124+d)
     }
     strip(ridge,j?smoke:under,mould,29,6,.062)
     seam(u=>ridge(u,.621,.054),.031,tape,metal,31)
   }
   const lip=(u,t,d=0)=>plate(.171+.653*u,.141+.138*t,.057+d)
   strip(lip,base,mould,31,6,.033)
   for(let j=0;j<3;j++)seam(t=>lip(.092+.286*j+t*.234,.5,.036),.057,j===2?signal:graphite,paint,11)
   // Narrow ceramic inset and two fixings outside the central load area.
   const kneePlate=(u,t,d=0)=>plate(.076+.848*u,.359+.064*abs(2*u-1)+(.513-.116*(2*u-1)**2)*t,.049+d)
   boundPanel(kneePlate,milk,shell,38,19,.085,7.1,2.9)
   welts(kneePlate,0,.041,titanium,metal,42)
   for(let i of [0,1])snap(kneePlate,.111+.778*i,.566,.049,.113,.076,i?signal:bronze)
   const shin=(u,t,d=0)=>{
     let v=.082+.751*u-.021*sin(PI*t)
     return P(v,mix(19.81+1.72*sin(TAU*u),39.9+.86*cos(TAU*v),t),.088+d)
   }
   boundPanel(shin,quartz,knit,83,51,.069,22.92,21.01)
   sides(shin,.089,.11,smoke,mould,61)
   for(let i of [.94,.99])welts(shin,i,.109,i>.96?graphite:smoke)
   const guard=(u,t,d=0)=>shin(.059+u*(.349+.094*t)+.013*t,.014+.932*t,.151+d)
   boundPanel(guard,dove,shell,45,48,.19,9.62,18.2)
   sides(guard,.066,.092,titanium)
   for(let i=0;i<3;i++){
     let link=(u,t,d=0)=>guard(.106+.789*u,.134+.086*i+.042*t+.063*sin(PI*u),.204+d)
     strip(link,i===0?signal:titanium,i===0?paint:mould,36,7,.072)
   }
 }
 function sleeves(s,b,A,sleeve){
   // A continuous padded sleeve with channels for the pressure hoses.
   const hem=u=>128.29+1.45*sin(TAU*u)-.72*cos(TAU*u)
   grid(94,157,(u,t)=>{
     const p=A(u,mix(81.6,hem(u)+.37,t))
     return [...p.slice(0,3),u*28.21,t*43.13,-1]
   },under,knit,true,s)
   grid(99,49,(u,t)=>{
     const point=sleeve(u,t)
     return [...point.slice(0,3),(u-.75)*35.32,t*9.875,-1]
   },graphite,mesh,true,s)
   anchor(1)
   ell([s*12.23,133.81,-.53],[3.58,6.51,5.34],under,mesh,51,29)
   const cap=(u,t,d=0)=>sleeve(.008+.482*u,.036+t*.926,.089+d)
   boundPanel(cap,milk,shell,56,48,.168,16.5,8.68)
   sides(cap,.047,.119,titanium,metal,45)
   for(let t of [.01,.064,.15,.957])welts(cap,t,.119,t==.064?signal:t>.9?smoke:edge,t==.064?paint:mould,59)
   // Circular mission patch, raked path and a star in enamel.
   const patch=(u,t,d=0)=>cap(.5+.171*sin(TAU*u)*t,.46-.267*cos(TAU*u)*t,.221+d)
   grid(60,14,(u,t)=>patch(u,t),graphite,mould,true,k=>s*V[k+4],'start')
   for(let [x,w,c] of [[1,.097,titanium],[.902,.05,signal],[.82,.048,tape]])welts(patch,x,w,c,metal,55)
   seam(u=>cap(.503+.116*sin(TAU*u),.463+.116*sin(TAU*u)+.06*cos(TAU*u),.312),.069,milk,knit,47)
   seam(u=>cap(.5+.052*sin(TAU*u),.461+.091*cos(TAU*u),.331),.041,signal,paint,29)
   snap(cap,.575,.592,.012,.026,.349,aqua)
   const upper=(u,t,d=0)=>A(u,mix(112.41+1.9*sin(TAU*u),hem(u)-.14,t),.052+d)
   boundPanel(upper,quartz,knit,86,52,.075,29.32,16.31)
   for(let i of [.026,.92,.973])welts(upper,i,.129,i>.97?edge:smoke)
   for(let i of [.017,.502])seam(t=>upper(i,t,.092),.106,titanium,mesh,49)
   const band=(u,t,d=0)=>upper(u,.494+.211*t,.123+d)
   boundPanel(band,s===-1?signal:graphite,knit,85,11,.089,29.56,3.28)
   for(let i of [0,.115,1])welts(band,i,.091,i===.115?milk:edge,metal,97)
   const wrap=(u,t,d=0)=>A(u,mix(82.26,99.61+1.55*sin(TAU*u),t),.11+d)
   boundPanel((u,t,d)=>wrap(u,.083+.917*t,d),graphite,mould,78,63,.092,24.12,15.19)
   for(let t of [.085,.123,.163,.879,.954,.991]){
     const mat=t>.99||t===.163?paint:metal
     welts(wrap,t,.148,mat===paint?signal:t<.08?smoke:titanium,mat,82)
   }
   const fore=(u,t,d=0)=>wrap(.937+.579*u,.182+.676*t,.172+d)
   boundPanel(fore,quartz,shell,46,46,.254,14.93,11.24)
   sides(fore,.063,.089,tape)
   instrument(s,(u,t,d)=>fore(.236+u*.427,.104+.79*t,.296+d),true)
   for(let j=0;j<3;j++)snap(fore,.791,.633+j*.129,.034,.039,.272,j?night:signal)
   for(let j=0;j<4;j++)seam(t=>A(.569+.383*t,86.81+j*2.225+.481*sin(t*PI),.298),.224,under,mesh,52)
 }
 function palm(s,b,P){
   anchor(b+2)
   const plate=(u,t,d=0)=>P(.102+u*.288,74.53+t*3.471+.304*sin(PI*u),.076+d)
   boundPanel(plate,dove,shell,36,26,.156,5.8,5.21)
   sides(plate,.077,.066,smoke,metal,19)
   for(let i of [0,1,2])seam(t=>plate(.157+.638*t,.45+.146*i,.212),.096,i?graphite:signal,mould,19)
   for(let j=0;j<3;j++)seam(t=>P(t,77.57+.411*j+.085*sin(t*TAU),.005+.094*smooth(-.31,.56,sin(TAU*t))),t=>.048+.097*smooth(-.27,.441,sin(TAU*t)),j===1?graphite:smoke,mould)
 }
 function finger(s,i,F){
   const thumb=i===4
   // A silicone grip wraps the tips and the inside of each finger.
   // A separate woven shell runs the full length of the back of the
   // digit. Small bellows across the joints let the pad compress.
   const bottom=thumb?0:-.052
   const cap=u=>(thumb?.741:.831)+.065*sin(TAU*u)
   const skin=(u,t,d=0)=>{
     const extra=(thumb?.167:.107)*smooth(1.,.925,t)-.05*G(t-.446,.081)
     return F(u,t,d+extra)
   }
   const tone=(u,t)=>{
     const y=mix(bottom,1.,t)
     const grip=max(smooth(cap(u)-.076,cap(u)+.021,y),smooth(.015,-.52,sin(TAU*u)))
     return graphite.map((g,i)=>mix(g,base[i]*.758,grip))
   }
   grid(40,88,(u,t)=>skin(u,mix(bottom,1,t)),tone,mould,true,-s)
   const axis=(u,t)=>{
     const x=2*u-1
     const a=.25+x*(.202-.025*t-.03*x*x*t**6)
     const y=mix(thumb?.111:.011,cap(a)+.007-.044*x*x,t)
     const hinge=thumb?G(y-.601,.092):G(y-.443,.091)+G(y-.731,.053)
     const rib=hinge*(.022+.021*cos(TAU*(y*15.92-.14*x*x)))
     const edge=sin(PI*t)**.26*sin(PI*u)**.44
     return [a,y,.003+edge*(.039+rib)]
   }
   const shellSurface=(u,t,d=0)=>{
     const [a,y,z]=axis(u,t)
     return skin(a,y,z+d)
   }
   grid(24,70,(u,t)=>[...shellSurface(u,t),u*2.26,t*(thumb?4.84:6.02),-1],dove,knit,false,-s)
   for(let u of [.047,.953]){
     seam(t=>shellSurface(u,t,.001),.024,smoke,mould,43)
   }
   // One colour-coded tracing stripe on the leading side of the index.
   if(i===0)seam(t=>shellSurface(.214,.047+.351*t,.013),.033,signal,paint,22)
   seam(u=>shellSurface(.05+.9*u,.984,.009),.031,titanium,mould,24)
   // Raised silicone lands on the finger tips. Do not thicken the
   // medial face, where the grip must rest on the leg in a tuck.
   for(let j=0;j<3;j++){
     const h=(thumb?.802:.858)+.024*j
     seam(u=>skin(.596+.31*u,h+.012*cos(TAU*u),.001),.017,base,mould,21)
   }
 }
 function boot(s){
   const foot=s<0?61:62,leg=foot-9
   // The flat last has a broad metatarsal platform, a rounded inner
   // toe, upturned outer tip and a rolled heel at push-off. The sole is
   // cut from the same stations as its stitching and segmented tread.
   const profile=[[-6.97,.01,.84,4.74,0],[-6.82,1.58,.54,7.41,.08],
     [-6.21,2.94,.33,9.13,.13],[-5.23,3.67,.241,10.92,.177],[-3.17,4.06,.241,12.82,.115],
     [-1,4.24,.261,13.48,0],[2,4.12,.59,11.21,-.071],[6,4.41,.433,8.92,.013],
     [9,4.828,.242,7.11,-.082],[11.6,4.972,.241,6.66,-.22],[13.61,4.71,.281,6.52,-.577],
     [15.54,3.86,.613,6.12,-1.06],[16.8,2.51,1.06,5.22,-1.52],[17.46,1.11,1.42,4.02,-1.77],
     [17.63,.01,1.62,3.42,-1.83]]
   const zAt=t=>mix(-6.97,17.63,.5-.5*cos(PI*t))
   function outline(z,shell=false){
     const [x,base,high,drift]=spline(profile,z)
     return [x*(shell?.961:1),base,high,12.5+drift]
   }
   // A rubber cup with an inset profile and a continuous raised lip.
   const rand=(u,t,d=0)=>{
     anchor(foot)
     const z=zAt(t),[x,base,,o]=outline(z),a=u*TAU
     const r=sgnpow(sin(a),.493),h=sgnpow(cos(a),.543)
     const fillet=.042+.958*smooth(-.26,1.99,x)
     return [s*(o+(x+d)*r),base+1.14+fillet*(1.14+d)*h,z]
   }
   // The polar outsole runs lengthwise. Read the two extreme points
   // from every hoop along its length for the plan-view outline.
   stations[1].push({key:6,side:s,start:n,count:69*77,hoop:69})
   grid(68,76,(u,t)=>rand(u,t),edge,mould,false,-s)
   for(let i of [-1,1]){
     const edgeLine=(u,t,d=0)=>rand(i*(.178+.108*u),t,.041+d)
     boundPanel(edgeLine,under,mould,11,61,.061,1.36,24.6)
     for(let u of [.032,.885])seam(t=>edgeLine(u,t,.086),.061,u>.2?smoke:edge,knit,69)
     seam(t=>edgeLine(.409,.601+.361*t,.119),.056,signal,paint,36)
   }
   // Overlapping chevrons are actual tread blocks, visible from below.
   for(let j=0;j<12;j++){
     let z=-5.28+1.849*j,[w,y,,x]=outline(z)
     for(let i of [-1,1]){
       ell([s*(x+i*w*.429),y+.1041,z],[w*.44,.334,.631],graphite,mould,14,10,.43)
       ell([s*(x+i*w*.74),y+.312,z+.26],[w*.21,.468,.67],under,mould,12,9,.456)
     }
   }
   function cover(u,t,d=0){
     const z=zAt(t),[x,base,high,o]=outline(z,true),a=u*TAU
     const low=base+1.19
     anchor(foot)
     const rise=sgnpow(cos(a),.652)
     return [s*(o+(x+d)*sgnpow(sin(a),.666)),(high+low)*.5+rise*((high-low)*.5+d),z]
   }
   grid(78,78,(u,t)=>cover(u,t),under,mould,false,-s)
   const cap=(u,t,d=0)=>{
     const v=(u-.5)*.627
     return cover(v,mix(.617+.056*cos(TAU*v)+.013*s*sin(TAU*v),.982,t),.089+d)
   }
   boundPanel(cap,quartz,shell,48,36,.142,15.21,7.23)
   for(let h of [.01,.091])welts(cap,h,.097,h>.05?titanium:edge,mould,47)
   for(let i of [-1,1])seam(t=>cap(.5+i*(.331+.129*t),.14+.737*t,.222),.084,smoke,mould,41)
   for(let j=0;j<3;j++){
     const strap=(u,t,d=0)=>cover((u-.5)*.566,.419+.068*j+.047*t+.019*cos(u*PI*2),.136+d)
     boundPanel(strap,j==2?graphite:dove,knit,51,9,.147,16.44,1.86)
     welts(strap,.166,.092,j==2?signal:titanium,metal,49)
   }
   const shaft=(u,t,d=0)=>{
     let a=TAU*u,r=sin(a),f=cos(a),h=5.67+17.76*t-.66*f
     let [w,l,z]=spline([[5,4.18,5.89,.21],[9,4.47,6.14,.041],[12,4.32,5.45,-.49],[15,4.19,5.14,-1.],
      [18.5,4.52,5.34,-1.11],[21,4.63,5.46,-1.31],[24.8,4.827,5.8,-1.426]],h)
     const ridge=.113*G(h-13.5,3.29)*cos(h*3.991+.774*sin(2*a))
     anchor(foot,leg,smooth(7.92,16.62,h))
     return [s*(12.5+(w+ridge+d)*r),h,z+f*(l+ridge+d)]
   }
   grid(83,75,(u,v)=>shaft(u,v),graphite,mesh,true,s)
   const counter=(u,t,d=0)=>shaft(.127+.741*u,.081+t*.481+.033*sin(u*PI),.127+d)
   boundPanel(counter,dove,shell,62,33,.119,22.86,10.44)
   sides(counter,.071,.097,titanium)
   welts(counter,.948,.112,under)
   const band=(u,t,d=0)=>shaft(u,.639+.344*t,.174+d)
   boundPanel(band,quartz,knit,79,19,.133,31.83,6.01)
   for(let i of [.012,.18,.316,.896,.999])welts(band,i,.149,i===.316?signal:i<.3?graphite:titanium,metal,94)
   for(let i=0;i<3;i++)seam(t=>band(.41+.18*t,.477+.152*i,.187),.097,night,mould,18)
   const dial=(u,t,d=0)=>shaft(.249+.063*t*sin(TAU*u),.56-.108*t*cos(TAU*u),.293+d)
   grid(45,12,(u,t)=>dial(u,t),edge,mould,true,k=>s*V[k+4],'start')
   for(let [i,c] of [[1,titanium],[.79,graphite],[.511,signal],[.3,night]])welts(dial,i,.126,c,metal,46)
 }
 function equipment(){
   for(let s of [-1,1])boot(s)
   // A locking ring returns inside the neck. Its front follows the
   // downward slope of the upper sternum to clear the jaw in a nod.
   anchor(1)
   const seals=[[0,9.91,8.89,140.83],[.121,10.08,8.57,142.04],[.221,9.91,8.48,143.44],
     [.359,9.27,8.1,144.36],[.48,8.42,7.37,145.04],[.579,6.78,6.13,145.16],
     [.712,5.34,5.02,145.49],[.801,4.753,4.52,146.08],[.912,3.969,3.91,146.22],[.966,3.167,3.16,145.58],[1,2.661,2.646,144.93]]
   const collar=(u,v,d=0)=>{
     const [x,z,h]=spline(seals,v),a=TAU*u
     const tilt=mix(1.67,.169,smooth(.24,.863,v))
     return [(x+d)*sin(a),h-tilt*cos(a)+smooth(.29,.63,v)*d,-.781-1.036*smooth(.566,.972,v)+(z+d)*cos(a)]
   }
   grid(148,69,(u,t)=>collar(u,t),edge,mould,true)
   for(let [t,r,c,mat] of [[.09,.213,under,mould],[.167,.214,titanium,metal],[.251,.163,milk,shell],[.306,.119,signal,paint],
     [.377,.139,night,mould],[.443,.183,titanium,metal],[.516,.155,graphite,mesh],[.565,.096,bronze,metal],
     [.691,.111,under,mould],[.764,.091,smoke,mould],[.817,.082,graphite,mould]])welts(collar,t,r,c,mat,154)
   for(let j=0;j<60;j++){
     const t=(j+.5)/60
     seam(u=>collar(t,.426+.085*u,.139),.069,j%5?edge:bronze,metal,6,5)
   }
   const center=(v,h,d=0)=>{
     const p=surface(1,0,h,d)
     return [v,h,p[2]]
   }
   for(let s of [-1,1]){
     const placket=(u,t,d=0)=>center(s*(.016+u*.893),99.17+t*43.26,.347+d)
     boundPanel(placket,graphite,mould,9,106,.129,.89,43.)
     seam(t=>placket(.96,t,.075),.069,titanium,metal,98)
   }
   zipper(100.53,141.88,.579,.201,j=>j<8?signal:titanium)
   for(let [h,w,l,d] of [[100.97,3.91,2.14,.868],[117.57,1.56,.961,.906],[139.07,1.78,2.19,.891]]){
     const mount=fasten(h<110?0:h<130?1:2,false,h)
     const at=(x,y,z)=>mount(x,y,d+z)
     // Hard fittings keep a constant section in the carrier frame.
     // The slide lock has a rubber saddle and two recessed release tabs.
     const main=h<110
     ell(at(0,0,-.197),[w,l,.514],edge,mould,52,27,.318)
     ell(at(0,0,.176),[w*.941,l*.919,.194],titanium,metal,56,24,.326)
     ell(at(0,0,.27),[w*.864,l*.797,.177],graphite,mould,54,26,.392)
     if(main){
       for(let i of [-1,1]){
         const tab=(u,t,d=0)=>{
           const y=2*t-1,x=2*u-1
           return at(i*(1.388+1.291*x*(1.-.094*y**6)+.18*y),1.239*y*(1.-.089*x**6),.412+.089*(1.-x*x)*(1.-y*y)+d)
         }
         grid(28,32,(u,t)=>tab(u,t),signal,paint,false,i)
         for(let x of [0,1])seam(t=>tab(x,t,.009),.041,red,mould,36)
         for(let y of [0,1])seam(t=>tab(t,y,.009),.04,red,mould,31)
         for(let j=0;j<5;j++){
           const grip=t=>tab(.49+.084*j,.237+.527*t,.024)
           seam(grip,.057,j==4?bronze:red,mould,16)
         }
         const arrow=(a,t)=>tab(.212+.114*t,.515+a*.152*t,.038)
         for(let a of [-1,1])seam(t=>arrow(a,t),.052,night,mould,12)
         for(let y of [-1,1]){
           ell(at(3.147*i,1.266*y,.334),[.135,.135,.065],night,mould,18,9)
           ell(at(3.147*i,1.266*y,.391),[.085,.085,.044],smoke,metal,18,8)
           seam(t=>at(3.147*i+(t-.5)*.1,1.266*y-.035*(t-.5),.433),.022,edge,mould,6)
         }
       }
       ell(at(0,-1.556,.367),[.572,.092,.077],night,metal,24,11,.541)
       ell(at(0,-1.556,.432),[.34,.044,.044],aqua,7,24,9,.465)
     }else{
       const y=h>130?.247*l:0
       for(let i of [-1,1]){
         const a=t=>at(i*(.107+.519*t),y+.297-.548*t,.473)
         seam(a,.085,tape,shell,16)
       }
       ell(at(0,y-.176,.457),[.148,.148,.097],aqua,7,21,14)
       if(h>130)for(let j=0;j<4;j++)seam(t=>at(-.76+1.52*t,-.925+.217*j,.451),.054,smoke,metal,19)
     }
   }
   pack()
 }
 function pack(){
   anchor(1)
   // The load-bearing frame is behind the thoracic spine, with a
   // floating lower edge above the lumbar expansion rings.
   const part=(p,r,c,mat=mould,shape=.34,nu=34,nv=19)=>ell(p,r,c,mat,nu,nv,shape)
   part([0,126.41,-10.97],[10.94,13.15,3.46],under,mould,.449,62,52)
   part([0,127.47,-13.69],[11.06,14.22,2.79],graphite,metal,.32,63,49)
   part([0,127.68,-15.85],[10.76,13.97,2.97],dove,shell,.328,73,54)
   part([0,128.34,-17.93],[9.01,11.86,1.31],milk,knit,.37,78,53)
   for(let s of [-1,1]){
     const x=s*9.29
     part([x,127.87,-17.66],[.903,12.99,.912],graphite,mould)
     part([x,128.21,-18.44],[.529,11.51,.353],s<0?signal:titanium,metal)
     // A recessed return behind the six rolled vanes. The leading
     // edge projects beyond the recess to cast its own thin shadow.
     const cx=s*4.36
     part([cx,134.93,-19.081],[3.52,3.54,.394],smoke,metal,.421,42,24)
     part([cx,134.93,-19.265],[3.39,3.42,.301],graphite,mould,.41,40,24)
     part([cx,134.93,-19.445],[2.91,2.84,.152],night,mould,.271)
     for(let i=0;i<6;i++){
       const y=132.792+.851*i
       const span=2.72-.143*abs(i-2.5)**2*.204
       part([cx,y,-19.618],[span,.172,.246],i===5?titanium:base,metal,.47,26,9)
       part([cx,y-.097,-19.831],[span-.125,.068,.052],smoke,metal,.417,22,7)
     }
     for(let i of [-1,1])for(let j of [-1,1]){
       const p=[cx+2.837*i,134.93+j*2.856]
       part([...p,-19.457],[.214,.211,.106],night,mould,1,14,10)
       part([...p,-19.509],[.141,.141,.087],titanium,metal,.904,16,9)
     }
     // Quarter-turn release with a central indicator.
     const tab=s*6.51
     part([tab,117.93,-18.984],[1.37,1.41,.51],night,metal,.46,35,16)
     part([tab,117.93,-19.413],[1.055,1.067,.22],base,metal,.77,35,15)
     part([tab,117.93,-19.596],[.872,.881,.194],edge,mould,.87,33,13)
     part([tab,117.93,-19.727],[.691,.698,.209],bronze,metal,.75,33,16)
     part([tab,117.93,-19.923],[.426,.13,.057],graphite,mould,.57,23,9)
     part([tab,119.149,-19.334],[.103,.189,.111],signal,paint,.47,16,9)

     // The ribbed supply line leaves a socket above the scapula, clears
     // the frame rail and turns through a ferrule into the side manifold.
     // Match derivatives at the two bends. A tight corner here would
     // invert the inside of the ferrule, even on a rigid back plate.
     const upper=[[9.437,139.02,-8.494],[10.09,139.52,-9.968],[13.426,139.5,-9.823],[13.426,135.925,-11.593]]
     const lower=[upper[3],[13.426,132.35,-13.363],[13.207,131.75,-13.47],[11.36,131.75,-13.47]]
     const cable=t=>{
       const [a,b,c,d]=t<.5?upper:lower,v=t<.5?2*t:2*t-1,h=1-v
       return a.map((x,i)=>(i?1:s)*(x*h*h*h+3*b[i]*h*h*v+3*c[i]*h*v*v+d[i]*v*v*v))
     }
     // Bevel the outer edges of each coupling down to the hose wall.
     const band=(l,h,r,c,mat=metal)=>tube(t=>cable(l+t*(h-l)),
       t=>mix(.414,r,smooth(0,.358,min(t,1-t))),c,mat,16,21)
     part([s*9.372,138.81,-8.538],[1.31,1.267,1.093],edge,mould,.86)
     part([s*9.62,139.1,-8.984],[.921,.96,.852],titanium,metal,.935)
     part([s*10.573,131.75,-13.47],[.734,1.62,1.79],under,mould,.443)
     part([s*11.205,131.75,-13.47],[.343,1.36,1.441],night,metal,.612)
     part([s*11.437,131.75,-13.47],[.345,1.071,1.071],smoke,metal,.892)
     part([s*11.68,131.75,-13.47],[.303,.894,.899],edge,mould,.95)
     const rings=[[0,...cable(.029)]]
     for(let i=1;i<=194;i++){
       const p=cable(.029+.909*i/194),prev=rings[i-1]
       rings.push([prev[0]+hypot(...sub(p,prev.slice(1))),...p])
     }
     tube(t=>spline(rings,rings[194][0]*t),t=>.473+.041*cos(21*t*TAU),graphite,mould,168,19)
     for(const [l,h,r,c,mat] of [[.042,.151,.757,smoke],[.083,.113,.796,graphite,mould],
       [.135,.173,.707,s<0?signal:tape,paint],[.155,.202,.591,under,mould],
       [.788,.941,.569,titanium],[.821,.864,.631,s<0?signal:tape,paint],
       [.854,.926,.692,base],[.906,.958,.749,graphite,mould]])band(l,h,r,c,mat)
     for(let j of [0,1,2]){
       part([s*10.961,119.295+1.036*j,-12.631],[.275,.186,1.47],edge,mould,.42,21,9)
       part([s*11.113,119.3+1.036*j,-12.671],[.162,.069,1.22],titanium,metal,.531,19,7)
     }
   }
   const card=(u,t,z)=>[7.06-14.12*u,123.77+5.23*t,z]
   grid(46,16,(u,t)=>[...card(u,t,-19.413),(995*u+17)/2048,(1151-336*t)/1600],quartz,26,false,1)
   part([0,123.61,-19.38],[6.83,.091,.082],signal,paint)
   part([0,120.74,-19.153],[4.611,.691,.38],graphite,mould,.372,36,18)
   part([0,120.74,-19.467],[4.26,.428,.163],night,mould,.534,29,15)
   for(let j=0;j<3;j++)part([-2.664+2.664*j,120.74,-19.58],[.931,.145,.162],j?base:aqua,j?metal:7,.613,26,13)
 }
 return {ease,armEase,lining,base,panels,sleeves,palm,finger,equipment}
}
