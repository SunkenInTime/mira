struct Rigid { real:vec4f, dual:vec4f }
struct PadContact { plane:vec4f, centre:vec3f, compression:f32 }
struct Scene {
 vp: mat4x4f, lightVP: mat4x4f, eye: vec4f, key: vec4f, fill: vec4f,
 pose: vec4f, fx: vec4f, stage: vec4f, bones: array<mat4x4f,64>,
 facePose:vec4f, night:vec4f, lens:vec4f, forward:vec4f, rigid:array<Rigid,64>, sole:vec4f, range:vec4f, response:array<vec4f,6>, lipBorder:array<vec4f,161>,
 eyeRims:array<vec4f,176>, lidRest:vec2f, fixation:vec2f, walk:vec4f, padContacts:array<PadContact,2>
}
@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var face: texture_2d<f32>;
@group(0) @binding(2) var atlas: texture_2d<f32>;
@group(0) @binding(3) var samp: sampler;
@group(0) @binding(4) var depth: texture_depth_2d;
@group(0) @binding(5) var pcf: sampler_comparison;
struct Vertex {
 @location(0) p: vec4f, @location(1) n: vec4f, @location(2) c: vec4f, @location(3) tex: vec4f
}
struct Out {
 @invariant @builtin(position) pos: vec4f, @location(0) w: vec3f, @location(1) n: vec3f, @location(2) c: vec3f,
 @location(3) uv: vec3f, @location(4) @interpolate(flat) mat: i32, @location(5) rest: vec3f, @location(6) clothWidth:f32,
 @location(7) gather:vec3f, @location(8) @interpolate(flat) joint:u32,
 @location(9) @interpolate(flat) anchor:u32
}
fn gazeAt(side:f32)->vec2f{
 // Accommodate to a shared point. Limit inward movement for the
 // inspection lens, which can get closer than a near fixation.
 let depth=clamp(scene.lens.y,76.,286.);
 let near=mix(156./depth,scene.fixation.y,scene.fixation.x);
 return (scene.pose.yz-vec2f(near*sign(side),-1.251))/36.;
}
fn eyelid(x:f32)->f32{
 return max(max(scene.pose.x,select(scene.fill.y,scene.fill.z,x>0.)),.179*scene.facePose.y);
}
// Read the same paired contours as the sculpt and the lash follicles.
fn lidU(x:f32)->f32{return clamp((x-92.)/188.,0.,1.);}
fn lidArcs(x:f32,side:f32)->vec3f{
 let s=175.*lidU(x);
 let i=min(174u,u32(s));
 let edge=mix(scene.eyeRims[i],scene.eyeRims[i+1u],s-f32(i));
 return vec3f(select(edge.xy,edge.zw,side>0.),max(0.,sin((3.14159265/175.)*s)));
}
// In scan coordinates Y increases downwards. The lower margin rises
// a little, the upper one follows gaze, and the two meet below centre.
// Closure travels across the eye and the outer corner lags slightly.
fn opening(x:f32,side:f32)->vec3f{
 let rim=lidArcs(x,side);
 let t=lidU(x);
 let close=eyelid(side);
 let shut=clamp(close+.22*close*(1.-close)*(.5-t),0.,1.);
 let look=scene.pose.z*rim.z;
 let upperArc=max(0.,scene.pose.w)*rim.z;
 // The tarsal plate follows the moving cornea. The lower margin
 // follows a high glance too, covering the bottom of the iris.
 let up=min(look,0.);
 // Close a fraction of the local aperture, with extra support on the
 // outer lower lid. The pose only changes the open ends of the blink.
 // Both edges still arrive at the same line on a wink or full closure.
 let rest=(rim.y-rim.x)*scene.lidRest;
 let top=rim.x+rest.x+.767*look-.236*up-(2.32+.96*scene.fx.w)*upperArc;
 let low=rim.y-rest.y*(1.+.42*smoothstep(.51,.86,t))+.174*look+.219*up;
 let meet=mix(rim.x,rim.y,.873+.033*t)+.219*look;
 return vec3f(mix(top,meet,shut),mix(low,meet,shut),rim.z);
}
// Thickness at the contact line plus the upper tarsal plate and the
// rounded edge of the lower lid. The derivative drives the shading.
// Seat the rendered surface on the optical cap instead of projecting
// it across the cheek. Solve for height along head Z, then roll the
// cap into the broader sclera. The two lid rims ride on that surface.
// All dimensions in the head chart are in centimetres.
fn eyeContour(pt:vec2f)->vec2f{
 let side=sign(pt.x);
 let apex=capCentre(side);
 let axis=capAxis(side);
 let u=(pt-apex.xy)*1.7222222;
 let f=dot(u,axis.xy);
 let a=.4*dot(axis.xy,axis.xy);
 let b=axis.z*(1.-.8*f);
 let c=f+.4*(dot(u,u)-f*f);
 let z=-2.*c/max(.15,b+sqrt(max(.0001,b*b-4.*a*c)));
 let radius=sqrt(max(.0,dot(u,u)+z*z-sq(f+axis.z*z)));
 let base=pt-vec2f(side*3.008,161.032);
 let rr=dot(base,base);
 let globe=7.496-.398*rr-.042*rr*rr-.037*base.x*side;
 let wet=mix(apex.z+z/1.7222222,globe,smoothstep(.909,1.303,radius));
 let area=1.-smoothstep(.461,1.511,rr);
 return vec2f(wet,area);
}
fn ridge(y:f32,edges:vec3f)->f32{
 let d=y-edges.x;
 let a=exp(-sq((d+3.24)/6.76));
 let pad=exp(-sq((d+13.24)/14.6));
 let b=exp(-sq((y-edges.y-4.51)/6.14));
 let shelf=exp(-sq((y-edges.y-10.17)/11.8));
 return edges.z*(.084*a+.037*pad+.071*b+.019*shelf);
}
// Draw the supratarsal crease through the socket independently of the
// lash line. It continues past the last lashes, turning into the temple.
// Eye coordinates here are 62 units per cm and run down the scan.
fn palpebralLine(x:f32,side:f32,edges:vec3f)->vec3f{
 let rim=lidArcs(x,side);
 let close=eyelid(side);
 let across=(x-196.)/98.;
 let arch=537.33+37.8*across*across-6.9*across+1.74*sin(.071*x+.63*sign(side))+1.91*sign(side);
 let travel=edges.x-rim.x;
 let fold=arch+.327*travel-2.1*scene.fx.w*rim.z;
 let reach=smoothstep(102.,151.,x)*(1.-smoothstep(253.,311.,x));
 let amount=reach*(1.-smoothstep(.02,.883,close))*(1.-.263*smoothstep(.8,1.14,abs(across)));
 return vec3f(fold,amount,across);
}
// Form the folded upper lid and its opposing lower roll on the shared
// socket mesh. The eye cap only defines the bearing surface at the rim.
// As it opens, the skin over the crease moves down while the thinner
// tarsal plate slides under it. Leave the actual contact lines in place.
fn palpebralShape(x:f32,y:f32,side:f32,edges:vec3f)->vec2f{
 let line=palpebralLine(x,side,edges);
 let u=line.z;
 let f=y-line.x;
 let upper=edges.x-y;
 let lo=y-edges.y;
 let stretch=eyelid(side);
 let span=smoothstep(96.,139.,x)*(1.-smoothstep(271.,300.,x));
 let outer=smoothstep(183.,278.,x);
 let bounds=smoothstep(461.,497.,y)*(1.-smoothstep(651.,694.,y));
 let hood=exp(-sq((f+11.7)/16.73));
 let valley=exp(-sq(f/5.16));
 let plate=exp(-sq((upper-11.1)/14.31));
 let upperMask=smoothstep(.09,6.06,upper);
 let fold=line.y*smoothstep(5.86,13.85,upper);
 let crown=(.064+.017*outer)*hood-.049*valley+.033*exp(-sq((f-10.19)/9.08));
 let lid=(.094+.019*outer)*span*plate*upperMask*(1.-.465*stretch);
 let lowMask=smoothstep(.093,6.21,lo)*span;
 let run=lo+3.4*u-1.56*sin(x*.047);
 let roll=exp(-sq((lo-10.51)/11.37));
 let trough=exp(-sq((run-28.4)/10.29));
 let orbital=exp(-sq((run-20.46)/15.5));
 let ridgeLow=.022*exp(-sq((lo-4.71)/4.29));
 let lines=(.58+.42*stretch)*(.013+.018*outer)*exp(-sq((run-24.24)/3.6));
 let cheek=lowMask*(ridgeLow+(.013+.032*outer)*roll-.005*trough+.031*orbital-.179*lines);
 // The outer corner is the meeting of two rounded plates. A thin
 // fold runs out from their common tendon, splitting at the temple.
 let a=x-278.;
 let u0=y-585.43-1.65*sign(side)+.227*a;
 let tendon=exp(-sq(a/22.4)-sq(u0/4.56));
 let spur=smoothstep(0.,15.,a)*(1.-smoothstep(16.,41.,a));
 let zip=.017*spur*(exp(-sq((u0+.216*a)/3.06))+.66*exp(-sq((u0-.42*a)/3.39)));
 let cushion=exp(-sq(a/20.36))*(.064*exp(-sq((u0+7.49)/10.4))+.031*exp(-sq((u0-9.49)/8.48)));
 let height=fold*(-.04*exp(-sq((f+3.68)/6.93))+.022*exp(-sq((f-4.7)/5.9)))
          +lowMask*.021*exp(-sq((lo-7.21)/6.81));
 // Keep the fold above the lash edge even at full depression. The
 // lower side of the tendon must never form a shelf over the sclera.
 let tissue=smoothstep(-.14,4.53,max(upper,lo));
 let depth=fold*crown+lid+cheek-.046*tendon-zip+.84*cushion*tissue;
 return vec2f(height,depth)*bounds;
}
// The two heads of each sternocleidomastoid run up from the clavicle
// and sternum to the mastoid. Construct their lines of action in the
// chest frame so they can slide under the skin opposite the turn.
fn collarToEar(p:vec3f,w:vec3f,t:f32)->vec3f{
  if(p.y<145.6 || p.y>157.17){return w;}
  let stem=scene.bones[1];
  let head=scene.bones[2];
  let ax=stem[0].xyz;let az=stem[2].xyz;
  let turn=atan2(dot(head[2].xyz,ax),dot(head[2].xyz,az));
  let root=vec4f(0.,p.y,mix(-1.83,-.895,smoothstep(147.8,152.9,p.y)),1.);
  let centre=mix(head*root,stem*root,t).xyz;
  let radial=vec2f(dot(w-centre,ax),dot(w-centre,az));
  let r=length(radial);let n=radial/max(.01,r);
  let h=clamp((p.y-145.02)/10.94,0.,1.);
  let height=smoothstep(145.79,148.1,p.y)*(1.-smoothstep(152.37,156.26,p.y));
  let front=.227+1.872*h+.042*sin(h*3.14159);
  let angle=turn*min(1.,.994*h-.028*sin(3.14159*h));
  var relief=0.;
  for(var s=-1.;s<2.;s+=2.){
    let load=smoothstep(-.28,1.31,-s*turn);
    let a=front*s+angle;
    let b=a+(.48*(1.-h)+.153)*s;
    let fissure=1.-dot(n,vec2f(sin(a),cos(a)));
    let sheet=1.-dot(n,vec2f(sin(b),cos(b)));
    let edge=a-.339*s;
    let shade=1.-dot(n,vec2f(sin(edge),cos(edge)));
    let valley=a+.772*s;
    let hollow=1.-dot(n,vec2f(sin(valley),cos(valley)));
    let band=exp(-fissure*(28.-11.*h));
    let flare=exp(-sheet*(16.+7.*h));
    relief+=(.134+.182*load)*band+(.097+.063*load)*flare
      -(.038+.021*load)*exp(-shade*19.)-.049*exp(-hollow*9.);
  }
  // Paired strap muscles taper towards a shallow midline depression
  // below the larynx. The hyoid travels part way around with the jaw.
  let centreLine=angle*.89;
  let av=dot(n,vec2f(cos(centreLine),-sin(centreLine)));
  let f=smoothstep(.12,.96,dot(n,vec2f(sin(centreLine),cos(centreLine))));
  let larynx=.045*exp(-sq((p.y-149.03)/.81))-.017*exp(-sq((p.y-147.47)/.98));
  let strap=.023*exp(-sq((abs(av)-.263)/.19))-.018*exp(-sq(av/.186));
  relief+=f*(strap+larynx*exp(-sq(av/.287)));
  let jacket=(1.-smoothstep(4.66,5.9,r))*(1.-.49*smoothstep(.51,3.3,p.z));
  // Soft tissue gathers under the chin when it is brought forward.
  // Downward travel is limited to the submental pad. Keep the point
  // of the chin and the skin in the collar fixed.
  let down=smoothstep(.09,.568,-dot(head[2].xyz,stem[1].xyz));
  let pad=exp(-sq((p.y-150.61)/1.811)-sq((p.z-4.12)/2.42)-sq(p.x/3.04));
  let shelf=smoothstep(146.89,148.37,p.y)*(1.-smoothstep(151.06,152.56,p.y));
  let compression=down*pad*shelf*(1.-smoothstep(6.25,7.84,p.z));
  let forward=normalize(head[2].xyz+stem[1].xyz*down*.456);
  let planeF=normalize(head[2].xyz-stem[1].xyz*dot(head[2].xyz,stem[1].xyz));
  let tuck=down*(1.-.69*scene.range.z)*exp(-sq(p.x/3.32))*(1.-smoothstep(151.02,152.8,p.y))*(1.-smoothstep(6.25,7.84,p.z));
  let glide=1.126*exp(-sq((p.z-2.17)/2.53))*smoothstep(145.63,149.71,p.y);
  let press=.531*exp(-sq((p.z-3.02)/2.36))*smoothstep(147.38,150.67,p.y);
  // The throat sweeps forwards just above the rim as the chin lowers.
  let follow=smoothstep(-.004,.351,-dot(head[2].xyz,stem[1].xyz));
  let arc=.876*exp(-sq(p.x/3.07)-sq((p.z-2.32)/1.94))*smoothstep(.35,1.79,p.z);
  let weight=exp(-sq((p.y-148.866)/2.001))*smoothstep(145.62,147.379,p.y)*(1.-smoothstep(150.81,152.61,p.y));
  let shift=(az*.729+planeF*.271)*(follow*arc*weight*(1.-scene.range.z));
  let soft=shift+(forward*.297-stem[1].xyz*.471+head[0].xyz*(p.x*.16))*compression
    +(planeF*glide-stem[1].xyz*press)*tuck;
  let hyoid=turn*.71;
  let support=smoothstep(-.073,1.,dot(n,vec2f(sin(hyoid),cos(hyoid))));
  let plane=smoothstep(145.95,147.38,p.y)*(1.-smoothstep(148.27,151.32,p.y));
  let inset=plane*support*(1.-.91*down)*(1.-smoothstep(2.7,5.,p.z))*(.074+.16*abs(sin(turn)));
  return w+soft+(ax*n.x+az*n.y)*(relief*height*jacket*.69-inset);
}
// Dual quaternion blending preserves the outer arc of the knee and
// elbow. Leave a little compression in the soft folds of the garment.
fn jointPoint(p:vec3f,i:u32,j:u32,t:f32)->vec3f{
 let A=scene.bones[i]*vec4f(p,1.);
 if(i==2u&&j==1u&&t<=0.){return collarToEar(p,A.xyz,0.);}
 if(t<=0.){return A.xyz;}
 let B=scene.bones[j]*vec4f(p,1.);
 if(t>=1.){
   if(i==2u&&j==1u){return collarToEar(p,B.xyz,1.);}
   return B.xyz;
 }
 let ra=scene.rigid[i];
 let rb=scene.rigid[j];
 let side=select(-1.,1.,dot(ra.real,rb.real)>=0.);
 let q=ra.real*(1.-t)+rb.real*(side*t);
 let d=ra.dual*(1.-t)+rb.dual*(side*t);
 let spin=cross(q.xyz,cross(q.xyz,p)+q.w*p);
 let translation=q.w*d.xyz-d.w*q.xyz+cross(q.xyz,d.xyz);
 let curved=p+2.*(spin+translation)/max(.0001,dot(q,q));
 if(i==2u&&j==1u){return collarToEar(p,curved,t);}
 return mix(mix(A.xyz,B.xyz,t),curved,select(.78,.51,j==0u||j==1u));
}
struct ControlPoint{p:vec4f,n:vec4f,c:vec4f,tex:vec4f}
@group(0) @binding(9) var<storage,read> control:array<ControlPoint>;
@group(0) @binding(14) var<storage,read> controlTail:array<ControlPoint>;
fn patternVertex(id:u32)->ControlPoint{
 let page=arrayLength(&control);
 if(id>=page){return controlTail[id-page];}
 return control[id];
}
@group(0) @binding(18) var<storage,read> tailoring:array<vec4f>;
@group(0) @binding(10) var<storage,read> neighbors:array<vec4u>;
@group(0) @binding(11) var<storage,read_write> draped:array<vec4f>;
@group(0) @binding(12) var<storage,read> garment:array<vec4f>;
fn isGarment(i:u32)->bool{
 return i>=u32(scene.range.x)&&i<u32(scene.range.y);
}
// A circular fillet between two moving limb axes. The layer on the
// compression side turns on a shorter radius; the outer layers slide
// past the joint instead of rotating independently about a single point.
fn bend(p:vec3f,head:u32,tail:u32,pivot:vec3f,span:vec2f,blend:vec3f)->vec3f{
 let A=scene.bones[head];let B=scene.bones[tail];
 let U=A[1].xyz;let S=B[1].xyz;
 let c=clamp(dot(U,S),-1.,1.);
 if(c>.995){return blend;}
 let angle=acos(c);
 let axis=normalize(cross(S,U));
 let Z=cross(axis,U);
 let Zd=cross(axis,S);
 let arm=vec4f(p.x-pivot.x,0.,p.z-pivot.z,0.);
 let a=(A*arm).xyz;let b=(B*arm).xyz;
 let depth=.5*(dot(a,Z)+dot(b,Z));
 let length=mix(span.x,span.y,smoothstep(-.74*span.x,.475*span.y,depth));
 let h=p.y-pivot.y;
 let w=smoothstep(.103,.72,angle);
 // A fixed arc changes fabric speed abruptly where it meets the
 // pelvis. Ease both contact points over a finite interval, sharing
 // the distance between the arc and the two straight tangents.
 let rim=select(0.,select(2.31,3.32,h>0.),head==0u);
 if(h>=length+rim){return mix(blend,(A*vec4f(p,1.)).xyz,w);}
 if(h<=-length-rim){return mix(blend,(B*vec4f(p,1.)).xyz,w);}
 let u=clamp(.5+.5*(abs(h)-length)/max(.001,rim),0.,1.);
 let slide=rim*u*u*u*(2.-u);
 let s=.5-.5*(h-sign(h)*slide)/length;
 let r=length*sqrt(max(.0001,(1.+c)/(1.-c)));
 let m=clamp(2.*length/(angle*max(.01,r-depth)),.423,1.19);
 let t=angle*(s+(m-1.)*s*(1.-s)*(1.-2.*s));
 let twist=s*s*(3.-2.*s);
 let d=mix(dot(a,Z),dot(b,Zd),twist);
 let lateral=dot(mix(a,b,twist),axis);
 let H=mix((A*vec4f(pivot,1.)).xyz,(B*vec4f(pivot,1.)).xyz,twist);
 let C=H+axis*lateral+U*(length-(r-d)*sin(t))+Z*(r-(r-d)*cos(t));
 return mix(blend,C+select(-S,U,h>0.)*slide,w);
}
// A fold cannot accommodate the rest depth of two layers at the
// front of the hip. Displace both patterns before the bend and blend
// out beyond the lower abdomen. Keep the centre of the yoke common
// to both sides during an asymmetric knee lift.
fn hipAllowance(p:vec3f)->vec3f{
 if(p.y<=68.5||p.y>=125.4||p.z<=.12){return p;}
 let AX=scene.bones[0][1].xyz;
 let c0=dot(AX,scene.bones[50][1].xyz);
 let c1=dot(AX,scene.bones[51][1].xyz);
 // Evaluate the hinge pressures before mixing across the pelvis.
 // Blending angles first gave the relaxed side a narrow moving ridge
 // when one leg opened while the other stayed drawn up.
 let localSide=1.-smoothstep(-.365,.144,select(c0,c1,p.x>0.));
 let joined=1.-smoothstep(-.365,.144,min(c0,c1));
 let curl=mix(joined,localSide,smoothstep(1.91,9.21,abs(p.x)));
 // Spread the return over the waist. Ending the pleat below the
 // first rib used to turn the raised placket inside out in the tuck.
 let top=123.3+2.1*scene.range.z;
 // The ribs still press into the abdomen when the knee is pulled
 // away mid-tuck. Preserve that shortening along the whole belt.
 let lean=1.-smoothstep(.47,.857,dot(AX,scene.bones[1][1].xyz));
 let gather=mix(curl,1.,lean*smoothstep(85,100.23,p.y));
 let response=gather*smoothstep(68.5,86.51,p.y)*(1.-smoothstep(99.7,top,p.y));
 let depth=max(0.,p.z-.12);
 let sweep=(.391+.022*scene.range.z)*response*smoothstep(0.,4.,depth);
 let out=sign(p.x)*smoothstep(.1,8.31,abs(p.x))*(1.-smoothstep(12.,18.,abs(p.x)));
 return p+vec3f(out*sweep*.87,0.,-depth*sweep);
}
fn hipPoint(p:vec3f,id:u32,blend:vec3f)->vec3f{
 let side=select(-1.,1.,id==51u);
 // As the hip folds the fabric bridges the rear cleft. Spread the
 // extensor mass up the ilium and ease the gluteal fold into the thigh.
 let x=abs(p.x);
 let fold=1.-smoothstep(.015,.8,dot(scene.bones[0][1].xyz,scene.bones[id][1].xyz));
 let seat=(1.-smoothstep(-9.,-4.,p.z))*exp(-sq((p.y-92.15)/7.76));
 // The yoke bridges the centre without flattening the whole underside
 // on a deep lift. Bring the thigh under its own half of the pelvis and
 // give the displaced volume room over the greater trochanter.
 let bias=(1.06+.196*exp(-sq((p.y-90.1)/4.52)))*exp(-sq((x-7.5)/6.53))-.556*exp(-sq(x/3.64));
 let stretch=exp(-sq((p.y-96.2)/5.64))*(1.-smoothstep(-9.12,-3.76,p.z));
 let middle=.854*exp(-sq(x/3.876))-.162*exp(-sq((x-6.44)/4.438))+.283*smoothstep(8.26,15.7,x);
 let spread=exp(-sq((p.y-94.11)/8.12))*smoothstep(9.14,16.93,x)*(1.-smoothstep(.47,7.82,p.z));
 let posterior=(1.-smoothstep(-8.,-.26,p.z))*exp(-sq((p.y-89.05)/9.4));
 let ease=1.-scene.range.z*.37;
 let correction=vec3f(side*(.332*spread-.128*smoothstep(4.1,15.3,x)*posterior),0.,
   bias*seat-.411*posterior*exp(-sq((p.y-84.73)/3.16))+ease*middle*stretch);
 // Ease out the last millimetre of displacement on the pelvic side.
 // In extension the inner end of the gluteal crease stays
 // anchored. As the hip flexes the lengthening hamstring smooths
 // the lateral roll first, then carries the remaining crease out.
 let advance=-dot(scene.bones[id][1].xyz,scene.bones[0][2].xyz);
 let pull=smoothstep(.053,.909,advance+.281*fold);
 // Follow the sloping fold on the fitted suit. The padded cover still
 // bends along the lower, more nearly horizontal return of the bladder.
 let flight=89.08-.114*(x-7.)+.505*exp(-sq((x-2.74)/2.976));
 let center=mix(flight,87.02-.052*(x-5.281)+.0425*sq(x-5.281),scene.range.z);
 let medial=smoothstep(1.02,4.19,x)*(1.-smoothstep(8.6,13.6,x));
 let edge=exp(-sq((p.y-center)/1.43))*exp(-sq((x-5.24)/4.81));
 let pad=exp(-sq((p.y-center-2.71)/2.76))*exp(-sq((x-5.64)/4.69));
 let release=posterior*pull*medial*(.317*pad-.477*edge);
 return bend(p+(fold*correction+vec3f(0.,0.,release))*(1.-smoothstep(104.,112.47,p.y)),0u,id,vec3f(8.*side,95.26,-1.1),vec2f(11.19-1.23*fold,14.01),blend);
}
// Compress two opposing layers into contact while preserving the order
// of every point across the fold. The slope stays positive on the plane.
// Beyond the contact strip the neighbouring tissue rolls back into place.
fn closedFold(travel:f32,pressure:f32,strip:f32,edge:f32)->f32{
 let t=smoothstep(strip,edge,abs(travel));
 return travel*mix(1.,.046+.954*t,pressure);
}
// Resolve compression on the inside of the knee with a moving plane
// between the calf and hamstrings. The front remains carried by the
// patella. The layers slide along the crease as they meet.
fn kneeFlex(p:vec3f,thigh:u32,pivot:vec3f,limb:vec3f,pelvis:vec3f)->vec3f{
 let shin=thigh+2u;
 let baseline=bend(p,thigh,shin,pivot,vec2f(6.28,15.71),limb);
 let A=scene.bones[thigh];let B=scene.bones[shin];
 let U=A[1].xyz;let D=B[1].xyz;
 let c=clamp(dot(U,D),-1.,1.);
 let close=1.-smoothstep(-.312,.343,c);
 let h=p.y-pivot.y;let r=abs(h);
 if(close<=0.||r>30.91){return baseline+pelvis;}
 let hinge=normalize(cross(D,U));
 let plane=normalize(U+D);
 let inward=normalize(U-D);
 let v=vec4f(p.x-pivot.x,0.,p.z-pivot.z,0.);
 let a=(A*v).xyz;let b=(B*v).xyz;
 let s=smoothstep(-12.11,12.11,h);
 let x=mix(dot(b,hinge),dot(a,hinge),s);
 let rDepth=mix(dot(b,cross(hinge,D)),dot(a,cross(hinge,U)),s);
 let d=rDepth-.681*scene.range.z*smoothstep(.74,3.11,rDepth)*exp(-sq(h/6.32));
 let layer=smoothstep(-2.9,3.17,d);
 let width=mix(10.71,11.57,layer)+scene.range.z*.91;
 let angle=acos(c)*.5*(smoothstep(-width,width,r)*2.-1.);
 let touch=(1.-smoothstep(-.73,-.35,c))*smoothstep(.81,3.87,d);
 let tendon=exp(-sq(h/6.72));
 let n=r*cos(angle)-d*sin(angle)-.329*r*tendon*touch;
 let floorGap=.045*r+.128*r/sqrt(3.7+h*h);
 let fade=r/sqrt(h*h+.77);
 // Blend into contact over a longer span where the hamstring
 // faces the calf. Preserve the spacing of the lining and the welt
 // as the outer thigh leaves the contact plane.
 let spread=(1.-scene.range.z)*smoothstep(9.4,19.25,r);
 let gap=(.436+.494*spread)*fade;
 let flat=.5*(n+floorGap+sqrt(sq(n-floorGap)+sq(gap)));
 let z=r*sin(angle)+d*cos(angle);
 let clip=smoothstep(.01,1.72,d);
 let cap=exp(-sq(h/6.4))*(1.-smoothstep(11.,15.,r));
 let depth=z+cap*(1.11+.51*(1.-layer))-.146*clip*exp(-sq(h/1.53))+.613*touch*tendon;
 let f=mix(n,flat,clip)*(1.-.236*(1.-layer)*cap);
 // Over a bent leg the quadriceps wrap the femoral condyle, then
 // meet a nearly planar kneecap. Below its pointed pole the tendon
 // takes a shorter route to the tibial tuberosity.
 let load=smoothstep(-.13,.694,-c);
 let front=(1.-smoothstep(-5.46,-1.14,d))*load;
 let hood=exp(-sq((h-3.28)/2.787));
 let pole=exp(-sq((h+.416)/1.817));
 let notch=exp(-sq((h+3.568)/2.095));
 let jaw=exp(-sq((h+6.461)/1.916));
 let ridge=exp(-sq(x/3.61));
 let neck=exp(-sq((h-5.985)/1.626));
 let fascia=exp(-sq((h+8.481)/3.394));
 let offset=front*(.934*notch-.274*jaw-.977*hood-.23*pole+.073*neck
                   +ridge*(.128*notch-.763*hood+.048*neck)+.132*fascia);
 let taper=front*(.683*exp(-sq((h+5.09)/3.151))-.338*exp(-sq((h-6.4)/3.818)));
 let inside=smoothstep(1.12,3.57,d);
 let force=inside*smoothstep(-.135,.397,-c)*smoothstep(4.65,7.4,depth);
 let bridge=force*exp(-sq(h/7.86))*(.65+.23*exp(-sq(x/3.71)));
 let origin=(A*vec4f(pivot,1.)).xyz;
 // The quadriceps tendon spans the gap from the muscle belly to
 // the superior pole. Carry the cloth on that tangent, in the
 // moving thigh frame, until both the cap and thigh agree.
 let transition=smoothstep(9.03,11.88,h);
 let fullness=(.716-.116*smoothstep(.5,.78,-c))*front;
 let sweep=fullness*(exp(-sq((h-9.386)/(3.485-.714*transition)))
                     +.292*exp(-sq((h-5.22)/2.346)));
 let radial=plane*sqrt(.5-.5*c)-inward*sqrt(.5+.5*c);
 let world=origin+hinge*x*(1.+.027*force*exp(-sq(h/11.5)))
     +plane*(sign(h)*f+taper)+inward*(depth+offset+bridge)+radial*sweep;
 let wide=(1.-scene.range.z)*smoothstep(.1,3.,h);
 let gain=1.-smoothstep(13.62-1.63*wide,23.43,r);
 let base=mix(baseline,world,gain*close)+pelvis;
 // Measure the two layers after rejoining the neighbouring joints.
 // Squashing only the isolated knee first can cross the leg on exit.
 let along=dot(base-origin,plane);
 let lift=dot(base-origin,inward);
 let nest=smoothstep(.36,.746,-c);
 let pressure=force*(1.-smoothstep(6.25+2.68*nest,13.414+6.053*nest,lift))*(1.-smoothstep(18.,22.97,r));
 let seated=closedFold(along,pressure,.47,4.313+1.467*nest);
 let drift=.21*sin(dot(base-origin,hinge)*.284+.174*lift)*exp(-sq(seated/3.946));
 // In the deepest bend the high calf meets the hamstrings above
 // the knee blend. The oblique contact sheet yields to the larger
 // thigh. Spread the padding where it first meets the other limb.
 let meet=smoothstep(.356,.712,-c)*smoothstep(11.85,18.21,lift)*(1.-smoothstep(25.4,30.87,r));
 let surface=-.553*smoothstep(15.,23.16,lift);
 let groove=seated+pressure*drift;
 let clearance=(groove-surface)*sign(h)-.092;
 let slide=.5*(sqrt(clearance*clearance+.697)-clearance)*meet;
 let spill=.036*clamp(dot(base-origin,hinge),-4.,4.);
 return base+plane*(groove-along+sign(h)*slide)+hinge*spill*slide;
}
fn fitLeg(p:vec3f,a:u32,b:u32,skinned:vec3f)->vec3f{
 var q=skinned;
 if(a==50u||a==51u){
   let side=select(-1.,1.,a==51u);
   let pivot=vec3f(9.71*side,52.77,.6);
   if(b==a+2u){return kneeFlex(p,a,pivot,q,vec3f(0.));}
   if(b==0u){
     // Continue the hip down the inner thigh along its entire weight
     // gradient. In a deep bend, add only the displacement from knee
     // contact in the common femur frame. Forcing either field through
     // a narrow crossfade here used to pinch the adductors in stance.
     var hip=hipPoint(p,a,q);
     let seam=smoothstep(75.31,89.13,p.y)*(1.-smoothstep(.0,5.89,abs(p.x)));
     if(seam>.00001){hip=mix(hip,hipPoint(p,101u-a,q),.5*seam);}
     if(p.y>=83.69){return hip;}
     let thigh=(scene.bones[a]*vec4f(p,1.)).xyz;
     return kneeFlex(p,a,pivot,thigh,hip-thigh);
   }
 }
 return q;
}

// Ease rotation in and out across the last few centimetres at either
// end. The middle interval has constant angular speed. The integral of
// each cubic shoulder joins it with matching first and second derivatives.
fn vertebralPhase(t:f32,w:f32)->f32{
 let q=min(t,1.-t);
 let u=min(q/w,1.);
 let angle=(w*u*u*u*(1.-.5*u)+max(0.,q-w))/(1.-w);
 return select(angle,1.-angle,t>.5);
}
// Sweep the rib sections along a common centreline. The endpoint
// directions are the pelvic and upper thoracic axes. Blending each
// vertebral joint locally used to put three kinks in the zip.
fn spinePoint(p:vec3f)->vec3f{
 let A=scene.bones[0];
 let B=scene.bones[1];
 let lo=107.8;let hi=134.4;
 if(p.y<=lo){return (A*vec4f(p,1.)).xyz;}
 if(p.y>=hi){return (B*vec4f(p,1.)).xyz;}
 let bottom=(A*vec4f(0.,lo,0.,1.)).xyz;
 let top=(B*vec4f(0.,hi,0.,1.)).xyz;
 let t=(p.y-lo)/(hi-lo);let s=1.-t;
 let m=clamp(.31*(hi-lo)+.69*length(top-bottom),19.4,30.);
 let flex=1.-smoothstep(.46,1.,dot(A[1].xyz,B[1].xyz));
 // Keep a finite inside radius where the belt meets the first
 // rib. Extend the tangents according to the thoracic bend.
 let p1=bottom+A[1].xyz*(m*(1.+0.109*flex)/3.);
 let p2=top-B[1].xyz*(m*(1.+0.082*flex)/3.);
 let c1=mix(mix(bottom,p1,t),mix(p1,p2,t),t);
 let c2=mix(mix(p1,p2,t),mix(p2,top,t),t);
 // Match the speed as well as the tangent of the straight portions.
 // The frame has to follow the bones in a weight transfer. Following
 // the slope of the displaced centreline through a small side shift
 // alone would tilt the whole bust even with level shoulders.
 let d0=A[1].xyz*(hi-lo-m*(1.+.109*flex));
 let d1=B[1].xyz*(hi-lo-m*(1.+.082*flex));
 let center=mix(c1,c2,t)+(d0*t*pow(s,4.)-d1*s*pow(t,4.))*1.000;
 let turn=vertebralPhase(t,0.162);
 let line=normalize(mix(A[1].xyz,B[1].xyz,turn));
 let d=mix(mix(p1-bottom,p2-p1,turn),mix(p2-p1,top-p2,turn),turn);
 let align=smoothstep(0.048,0.61,flex)*0.509;
 let U=normalize(mix(line,normalize(d),align));
 let x=mix(A[0].xyz,B[0].xyz,t*t*(3.-2.*t));
 let Z=normalize(cross(x,U));
 let X=cross(U,Z);
 // A small lateral gain as the abdomen shortens helps carry the
 // abdominal wall into the lower ribs without folding the front panel.
 let mid=16.*t*t*s*s*flex;
 let soft=1.-smoothstep(120.,129.4,p.y);
 let load=mid*(.53+.47*soft);
 return center+X*p.x*(1.+.028*load)+Z*p.z*(1.+.061*load);
}

// Tension across the lower back takes up the lumbar hollow as the hips
// flex. Carry it through the waistband, piping and centre zip together.
fn roundBack(p:vec3f,base:vec3f)->vec3f{
 if(p.y<87.||p.y>131.){return base;}
 let A=scene.bones[0];let B=scene.bones[1];
 // The lower ribs follow a weight shift later than the shoulder line.
 // Preserve the flank on the loaded side from the belt to the last rib,
 // easing it out as the hips fold or both feet leave the ground.
 let cant=dot(A[0].xyz,B[1].xyz);
 let erect=smoothstep(.77,.959,dot(A[1].xyz,B[1].xyz));
 let hold=smoothstep(97.6,109.7,p.y)*(1.-smoothstep(111.2,124.4,p.y));
 let lift=clamp(cant,-.206,.206)*hold*erect*(4.623-2.344*scene.range.z);
 let q=base+normalize(A[0].xyz+B[0].xyz)*lift;
 if(p.z>1.2){return q;}
 let curl=smoothstep(.048,.87,dot(B[1].xyz,A[2].xyz));
 let flex=1.-smoothstep(.0,.92,min(dot(A[1].xyz,scene.bones[50][1].xyz),dot(A[1].xyz,scene.bones[51][1].xyz)));
 let hang=curl*(.36+.64*flex);
 let lumbar=exp(-sq((p.y-109.44)/8.24));
 let sacrum=exp(-sq((p.y-101.4)/7.21));
 let shell=1.-smoothstep(-7.1,.13,p.z);
 let side=smoothstep(3.41,13.57,abs(p.x));
 let easing=(1.-smoothstep(-.37,1.1,p.z))*lumbar;
 let rear=hang*shell*(1.096*lumbar-.206*sacrum)*(.97-.27*side);
 return q-normalize(.57*A[2].xyz+.43*B[2].xyz)*rear+A[0].xyz*(p.x*.048*hang*side*easing);
}

// A bonded stretch layer. Sample the change in length of a material
// line that straddles a joint. The pattern is already cut under tension,
// so the first few percent of compression only take up that pretension.
// Store compression in W for the knitted finish. Use the same field for
// the piping and the laminate so folds never leave the trim behind.
fn compression(p:vec3f,upper:u32,lower:u32,lo:f32,hi:f32)->f32{
 let bottom=(scene.bones[lower]*vec4f(p.x,lo,p.z,1.)).xyz;
 let top=(scene.bones[upper]*vec4f(p.x,hi,p.z,1.)).xyz;
 let ratio=length(top-bottom)/(hi-lo);
 return clamp((.967-ratio)*2.97,0.,1.);
}
fn pleat(distance:f32,width:f32)->f32{
 let u=distance/width;
 return exp(-u*u)-.443*exp(-sq((u-1.65)*.878))-.224*exp(-sq((u+1.62)*.607));
}
// Displacement is expressed on the cut pattern, so panels, zip tapes
// and stitched trim remain on the same moving surface. Fade to fixed
// points along the sternum, collar, seat seam and bony landmarks.
fn compliance(p:vec3f,a:u32)->vec3f{
 if(a!=0u&&a!=50u&&a!=51u){return p;}
 let h=p.y;let x=abs(p.x);
 let j=select(0u,1u,p.x>0.);
 let s=sign(p.x);
 let side=smoothstep(.57,5.15,x);
 let eva=scene.range.z;
 var q=p;
 if(h>112.&&h<145.){
   let phase=scene.response[0].w*(1.-.57*eva);
   let ribs=smoothstep(112.,123.6,h)*(1.-smoothstep(133.7,145.,h));
   let wall=smoothstep(-9.,6.83,p.z);
   let radial=vec3f(p.x*.0076,.052+.039*wall,p.z*.0092);
   q+=radial*phase*ribs;
   let upper=scene.response[j].xyz;
   let front=smoothstep(4.67,11.84,p.z);
   let sling=smoothstep(118.8,126.08,h)*(1.-smoothstep(131.42,142.51,h));
   let edge=1.-smoothstep(8.6,14.11,x);
   let effort=front*sling*side*edge;
   let under=exp(-sq((h-124.06)/3.31));
   q+=effort*(upper+vec3f(-.17*upper.y*s*under,0.,upper.y*(.24-.386*under)));
   // A raised humerus tensions the sling towards the axillary fold.
   // Resolve elevation and forward reach in the current thorax frame.
   // Keep the band and centre placket quiet while the outer cup lifts.
   let arm=scene.bones[21u+22u*j][1].xyz;
   let vertical=dot(arm,scene.bones[1][1].xyz);
   let lateral=-s*dot(arm,scene.bones[1][0].xyz);
   let reach=-dot(arm,scene.bones[1][2].xyz);
   let abduction=smoothstep(.014,1.336,1.-vertical);
   let flexion=smoothstep(.064,.931,reach);
   let strap=smoothstep(121.96,131.73,h)*(1.-smoothstep(135.56,144.96,h));
   let returnEdge=exp(-sq((h-127.84)/3.87));
   let cup=smoothstep(1.35,6.68,x)*(1.-smoothstep(10.,14.28,x));
   let support=cup*smoothstep(3.88,9.03,p.z)*(1.-.79*eva);
   let raised=abduction*(.749*strap+.26*returnEdge);
   let slide=(.327*lateral-.286*flexion)*(.88*strap+.241*returnEdge)*smoothstep(.008,.231,1.-vertical);
   let press=(-.292*abduction+.147*flexion)*strap-.202*abduction*returnEdge;
   q+=support*vec3f(s*slide,raised+.084*flexion*strap,press);
 }
 if(h>=64.&&h<108.){
   let hip=scene.response[2u+j].xyz;
   let body=smoothstep(82.,91.,h)*(1.-smoothstep(96.,107.6,h));
   let back=smoothstep(3.68,10.51,-p.z);
   let shell=body*side*back;
   let fold=1.-smoothstep(.39,.938,dot(scene.bones[0][1].xyz,scene.bones[50u+j][1].xyz));
   // The underfold opens on the stepping leg. On the trailing
   // side the tissue moves up and the knitted layer bunches at the
   // inner end of the fold. Evaluate in the pelvis frame.
   let thighAxis=scene.bones[50u+j][1].xyz;
   let fore=-dot(thighAxis,scene.bones[0][2].xyz);
   let cosine=dot(thighAxis,scene.bones[0][1].xyz);
   let effort=clamp(fore*2.65,-1.,1.)*smoothstep(.076,.819,cosine);
   let top=exp(-sq((h-94.67-.22*(x-8.))/5.42));
   let foldLine=exp(-sq((h-86.335+.072*(x-6.)-.042*sq(x-6.))/2.41));
   let under=exp(-sq((h-89.95+.047*(x-5.94))/2.918));
   let lift=exp(-sq((x-5.982)/4.29));
   let outside=exp(-sq((x-12.73)/4.661));
   let variation=effort*back*side*(1.-.491*eva)*smoothstep(71.,80.,h)*(1.-smoothstep(100.,107.92,h));
   let muscle=vec3f(-s*.093*top*outside,-.396*(lift+.362*outside)*top,
              .361*top*(.614*lift+outside)+lift*(.221*under-.332*foldLine));
   q+=hip*shell*(1.-.79*fold)+muscle*variation;
   let quad=scene.response[4u+j].xyz;
   let base=smoothstep(64.,73.2,h)*(1.-smoothstep(80.,92.31,h));
   let outer=smoothstep(3.42,9.16,x);
   let free=base*outer*smoothstep(-3.1,5.61,p.z);
   let load=scene.response[2u+j].w*scene.response[1].w*(1.-.76*eva);
   let crest=load*exp(-sq((h-69.51)/6.3)-sq((x-10.13)/4.35));
   q+=(quad+vec3f(.019*s,-.066,.103)*crest)*free*(1.-.651*fold);
 }
 if(h>27.&&h<51.){
   let calf=scene.response[4u+j].w;
   let peak=exp(-sq((h-40.81)/5.2));
   let weight=peak*smoothstep(27.,34.,h)*(1.-smoothstep(44.,51.,h));
   let tension=calf*weight*smoothstep(.64,5.31,-p.z)*(1.-.68*eva);
   q+=vec3f(.016*(x-10.1)*s,.19,-.123)*tension;
 }
 return q;
}

// Arc length and tangent of the tread at the ball of the foot. Its
// rolled contact path in motion.js uses the same map and neutral axis.
fn flexSole(p:vec3f,j:u32)->vec3f{
 let start=scene.sole.z;let run=scene.sole.w;
 let s=clamp(p.z-start,0.,run);
 let angle=scene.sole[j]*s/run;
 if(angle<=0.){return p;}
 // Analytic limits at release. Dividing by a nearly zero angle here
 // makes the welt snap between texels on native GPU sine hardware.
 let v=angle*angle;
 let sinc=1.+v*(-1./6.+v*(1./120.-v/5040.));
 let arc=angle*(.5+v*(-1./24.+v*(1./720.-v/40320.)));
 let after=p.z-start-s;
 let h=p.y+arc*(s-angle*p.y)+after*angle*sinc;
 let z=p.z+s*(sinc-1.)-angle*(after*arc+p.y*sinc);
 return vec3f(p.x,h,z);
}
// The patella rolls into the trochlear groove as the two bones turn.
// The hinge already carries the large rotation. Transport just the
// local imprint under the fabric, including its tapered lower pole.
fn capImprint(x:f32,h:f32,load:f32)->f32{
 let y=h-.051*x;
 let width=1.608+.651*smoothstep(-3.,.69,y);
 let pole=exp(-sq((x+.188-.12*y)/width)-sq(y/2.257));
 let tendon=exp(-sq((x+.37)/2.226)-sq((y+3.15)/1.14));
 return (.408-.162*load)*pole-(.119-.086*load)*tendon;
}
fn glide(p:vec3f,lateral:f32,thigh:u32)->f32{
 let flex=1.-clamp(dot(scene.bones[thigh][1].xyz,scene.bones[thigh+2u][1].xyz),-1.,1.);
 let load=smoothstep(.008,1.138,flex);
 let progress=sqrt(.5*flex+.0001);
 let mask=smoothstep(1.2,4.73,p.z)*(1.-smoothstep(7.62,10.13,abs(p.y-53.)));
 let y=p.y-53.002;
 let x=lateral+.108+.055*y;
 let shift=.377*load-.121*exp(-sq((progress-.281)/.159));
 let slide=1.181*progress*progress+.51*progress;
 let tilt=.162*load;
 let moved=capImprint(x-shift+tilt*y,y+slide,load);
 let pull=.073*load*exp(-sq((x+.34)/2.264)-sq((y-3.59)/2.79));
 return (moved-capImprint(x,y,0.)+pull)*mask*(1.-.56*scene.range.z);
}
fn flexCloth(p:vec3f,a:u32)->vec4f{
 let lateral=abs(p.x);
 let h=p.y;
 let side=sign(p.x);
 let az=atan2(p.z,max(.0001,lateral));
 if((a==0u||a==50u||a==51u)&&h>106.&&h<133.){
   let tight=compression(p,1u,0u,103.2,131.1);

   let flank=smoothstep(1.6,10.7,lateral);
   let warp=abs(p.z)*(.364+.069*side)-.13*lateral+.514*sin(.72*p.z+.83*side);
   let ripple=sin(.53*h+.31*lateral+.24*p.z+1.73*side)+.361*sin(.69*p.z+.52*lateral);

   let mask=smoothstep(106.,111.4,h)*(1.-smoothstep(123.,132.,h));
   let diagonal=h+warp+side*.52+.41*ripple;
   let diagonal2=h-warp+side*.71-.35*ripple;
   let folds=pleat(diagonal-115.3,.81)*.84+pleat(diagonal-117.87+.15*p.z,.63)*.64
       +pleat(diagonal-121.09,.91)*.57+pleat(diagonal2-109.1,.97)*.76
       +pleat(diagonal2-120.34+.17*lateral,.69)*.504;
   let middle=(.91*pleat(h-114.35+.16*lateral,.87)+.83*pleat(h-117.21-.12*lateral,.676)+.78*pleat(h-120.84-.09*lateral,.79));
   let zip=smoothstep(.46,2.43,lateral);
   let wave=mix(middle,folds,flank)*zip;
   let gathering=.51+.49*sin(.435*p.z+.204*lateral+.794*h+1.993*side);
   let boundary=1.-smoothstep(5.,10.3,lateral);
   let transverse=(.661*pleat(h-121.81-.113*lateral+.27*ripple,.604)+pleat(h-124.23+.2*ripple,.53));
   let hem=transverse*smoothstep(5.43,8.12,p.z)*boundary*zip;
   // The EVA placket restrains the bellows over the abdominal zip.
   let facing=scene.range.z*(1.-smoothstep(3.69,10.44,lateral))*smoothstep(5.,9.,p.z);
   // The underlayer gives beneath the frontal bellows. Carry the
   // fine puckers to the sides as the placket takes the load.
   let block=smoothstep(.48,.93,tight)*smoothstep(1.,8.6,p.z);
   let tension=(.084+(.158-.047*scene.range.z)*tight)*mask*(.571+.611*gathering)*(1.-.463*facing)*(1.-.67*block);
   let direction=normalize(vec3f(p.x*.69,0.,p.z)+vec3f(.00001));
   var takeUp=0.;
   if(scene.range.z<.5 && a==0u){
     // Two small folds spring from the belt stay. Keep the inner
     // ends flat beneath the placket, and release them in a tuck.
     let dart=h-112.87-.54*lateral-.34*side-.21*ripple;
     let zone=smoothstep(4.8,8.4,p.z)*smoothstep(1.94,4.,lateral)*(1.-smoothstep(6.67,10.09,lateral));
     let tip=pleat(dart,.614)*(.113-.009*lateral);
     let returnFold=.052*pleat(dart-3.79+.399*lateral,.489);
     takeUp=zone*mask*(1.-.77*block)*(tip+returnFold);
   }
   return vec4f(p+direction*(tension*wave+.059*hem+takeUp),tight*mask);
 }
 if((a==50u||a==51u)&&h>70.9&&h<106.49){
   let tight=compression(p,0u,a,78.65,106.9);
   let patternY=h-(3.05+1.03*smoothstep(71.,85.,h)-1.9*smoothstep(99.,107.,h));
   let front=smoothstep(1.,7.8,p.z);
   let angle=atan2(lateral-8.51,max(.01,p.z));
   // Two diagonal ridges leave the inner leg. When the femur is
   // lifted the inner ridge rolls toward the belt and the second
   // one fans out toward the side. At extension the tape lies flat.
   let forward=-dot(scene.bones[0][2].xyz,scene.bones[a][1].xyz);
   let step=smoothstep(-.341,.713,forward);
   let legSide=lateral-8.42;
   let lateralBias=smoothstep(5.,14.1,lateral);
   let guide=patternY-87.06-.379*legSide-.0216*sq(legSide)+side*.341;
   let sway=sin(.55*lateral-.258*h+.854*side);
   let dart=guide-1.4*step+.453*sway;
   let rise=dart+.57-.201*p.z+.162*legSide-.68*step*lateralBias;
   let run=dart+3.091+.83*sin(2.083*angle)-.188*legSide+.266*step;
   let shift=dart-4.392-.238*p.z-.236*legSide+.911*step*lateralBias;
   let gatherEdge=exp(-sq((legSide-.828)/5.98));
   let gatherHigh=exp(-sq((legSide+1.624)/5.74));
   let fold=.614*pleat(run,.965)*gatherEdge+pleat(rise,.793)*gatherHigh
        +.661*pleat(shift,.951)*gatherEdge+.27*pleat(shift-2.37-.622*sway,.713)*gatherHigh;
   let mask=smoothstep(74.5,83.1,patternY)*(1.-smoothstep(96.4,103.05,patternY))*front*smoothstep(.837,4.21,lateral);
   let dir=normalize(vec3f(p.x-7.91*side,0.,max(1.,p.z)));
   let edge=1.-smoothstep(.17,.91,tight);
   let arc=patternY+.182*legSide-.031*sq(legSide);
   let back=smoothstep(3.,7.49,-p.z);
   let hamstring=exp(-sq((lateral-4.78)/4.07))*back*smoothstep(.094,2.92,lateral);
   let pinch=(pleat(arc-83.06,.708)-.419*pleat(arc-80.96+.097*lateral,.905))*hamstring;
   let ease=smoothstep(68.5,74.1,patternY)*(1.-smoothstep(82.61,89.18,patternY));
   let split=smoothstep(1.1,4.01,lateral)*(1.-smoothstep(8.3,14.77,lateral));
   let sweep=patternY+.283*sqrt(sq(legSide)+.843)+.121*p.z+.512*sin(.61*lateral-.21*h)-step*(.281+.28*angle);
   let tension=front*split*(.63*pleat(sweep-80.74,.819)+pleat(sweep-84.676,.586)+.61*pleat(sweep-86.77,.791));
   let release=smoothstep(.437,.834,dot(scene.bones[0][1].xyz,scene.bones[a][1].xyz));
   let gather=(.089*pinch*release+.052*tension*(.354+.241*edge+.308*step))*ease;
   let feed=(.048+.021*sin(.236*h+.474*lateral+.67*side)+.118*tight)*(.629+.485*step);
   // Pull the bias tape taut above the moving fold. Its free edge
   // takes up the slack while the middle lies flat against the thigh.
   let relief=mix(.192,1.,release);
   let takeUp=(dir*fold*mask*feed*(1.-scene.range.z*.31)+vec3f(.0,.0,gather))*relief;
   return vec4f(p+takeUp,tight*mask);
 }
 if((a==50u||a==51u)&&h>41.1&&h<64.3){
   let tight=compression(p,a,a+2u,39.,65.);
   let lateralK=lateral-9.71;
   let wave=h-52.77-lateralK*.422-.126*p.z-.578*sin(az*4.54+side*.75)+.26*sin(.49*h+.61*lateralK+1.09*side);
   let support=(.51+.49*smoothstep(.31,4.1,abs(lateralK)))*(1.-smoothstep(1.31,5.,p.z));
   let mask=smoothstep(41.1,46.,h)*(1.-smoothstep(58.21,64.3,h))*support;
   let fold=.78*pleat(wave+4.5,.82)+.916*pleat(wave+1.03,.76)+
            pleat(wave-2.02,.73)+.77*pleat(wave-4.78-.31*p.z,.679);
   let dir=normalize(vec3f(lateralK*side,.00001,p.z-.23));
   let front=vec3f(0.,0.,glide(p,lateralK,a));
   return vec4f(p+front+dir*(fold*mask*((.068+.093*tight)*(1.-.47*scene.range.z))*(.8+.245*sin(.71*h-.577*lateralK))),tight*mask);
 }
 return vec4f(p,0.);
}

// Resolve forearm roll about the bone, separately from elbow flexion.
// The sides of the hinge follow the epicondyles. The point of the
// ulna travels below them into flexion. All coordinates are in cm.
fn crook(p:vec3f,upper:u32,raw:vec3f)->vec3f{
 let A=scene.bones[upper];
 let B=scene.bones[upper+1u];
 let side=sign(p.x);
 let pivot=vec3f(side*18.16,110.93,.66);
 let d=p-pivot;
 let u=normalize((A*vec4f(-4.44*side,27.94,-1.06,0.)).xyz);
 let v=normalize((B*vec4f(-4.84*side,24.51,-1.94,0.)).xyz);
 let c=clamp(dot(u,v),-1.,1.);
 if(c>.999){return raw;}
 let theta=.5*acos(c);
 let x=normalize(cross(v,u));
 let y=normalize(u+v);
 let z=normalize(u-v);
 let a=(A*vec4f(d,0.)).xyz;
 let b=(B*vec4f(d,0.)).xyz;
 let m=vec2f(dot(a,x),dot(a,cross(x,u)));
 let n=vec2f(dot(b,x),dot(b,cross(x,v)));
 let w=smoothstep(-10.,10.,d.y);
 let q=atan2(m.x*n.y-m.y*n.x,dot(m,n)+.00001)*(1.-w);
 let radius=mix(length(n),length(m),w);
 let arc=(m*cos(q)+vec2f(-m.y,m.x)*sin(q))*(radius/max(.001,length(m)));
 let along=mix(dot(b,v),dot(a,u),w);
 let h=abs(along);
 let outer=1.-smoothstep(-2.66,1.5,arc.y);
 let tuck=smoothstep(.15,1.23,theta);
 let rear=outer*exp(-sq(arc.x/1.86));
 let tip=.693*exp(-sq((along+.538+.784*tuck)/1.77))+.151*exp(-sq((along+3.64)/4.3));
 let joint=(.311-.073*side*sign(arc.x))*exp(-sq((along-.457)/1.67)-sq((arc.y+.56)/1.79));
 let hollow=.196*exp(-sq((along-1.81)/1.33)-sq((abs(arc.x)-1.83)/.89));
 // The short head of biceps rolls towards the shoulder as the
 // forearm closes. Broaden the radial side below it and release the
 // long plane of the triceps behind the hinge.
 let effort=smoothstep(.097,.892,theta)*(1.-scene.range.z);
 let flexor=effort*exp(-sq((along-10.35+side*arc.x*.28)/6.71));
 let extensor=effort*exp(-sq((along+3.66+arc.y*.45)/3.58));
 let flare=flexor*.062+extensor*.043*smoothstep(-.881,1.81,arc.x*side);
 // The exposed epicondyles have their own surface in the rest
 // mesh. A tight bend spreads the tendons to either side. Keep the
 // padding over the pressure suit's hinge at full width.
 let spread=mix(.164+.115*tuck,.36,scene.range.z);
 let l=arc.x*(1.+joint*spread+.041*tuck*exp(-sq(along/4.1))+flare);
 let width=mix(6.84,7.34,outer)+scene.range.z*.97;
 let angle=theta*(smoothstep(-width,width,along)*2.-1.);
 let shortHead=flexor*(.411*exp(-sq((arc.x+.514*side)/2.635))*smoothstep(.07,2.66,arc.y)+.125*outer);
 let tendon=effort*.165*outer*exp(-sq((along-3.13)/2.516)-sq(arc.x/1.87));
 let radiusPad=extensor*exp(-sq((arc.x-side*1.51)/2.514))*smoothstep(.1,2.462,arc.y);
 let r=arc.y+shortHead+tendon+.232*radiusPad-(tip*.481-hollow)*rear*(.37+.29*tuck)-.527*scene.range.z*tuck*exp(-sq(along/4.57))*smoothstep(1.,2.83,arc.y);
 let inner=smoothstep(.453,2.49,r);
 let crease=exp(-sq((along+.155*side*arc.x-.158)/(.692-.177*effort)));
 let pad=.269*exp(-sq((along-4.65)/3.4))+.196*exp(-sq((along+3.39)/2.5));
 let compressed=smoothstep(.625,1.1,theta);
 let touch=compressed*inner*h*exp(-sq(h/6.73));
 let projected=h*cos(angle)-r*abs(sin(angle))-.439*touch;
 // When the inside surfaces meet, flatten soft tissue against
 // the bisector rather than allowing it through the opposite arm.
 let gap=.051+.116*exp(-sq(h/1.62))+.037*exp(-sq(arc.x/1.69));
 let bound=gap*h/sqrt(h*h+1.6);
 let response=projected-bound;
 let bulge=.372*h/sqrt(h*h+.42);
 let smoothLimit=.5*(projected+bound+sqrt(response*response+bulge*bulge));
 var reach=sign(along)*mix(projected,smoothLimit,smoothstep(.33,.915,theta));
 var depth=along*sin(angle)+r*cos(angle)+inner*(pad-(.142+.102*effort)*crease+.58*compressed*exp(-sq(h/4.8)))*(.47+.53*tuck);
 // The forearm rolls into the belly of biceps. In a right-angle bend
 // the skin over the inside tendon bridges the triangular space between
 // the two bones. Shorten the cleft as the hand rises. The fabric on
 // the pressure suit instead folds on the outside of the bellows.
 let work=smoothstep(.186,.846,theta)*(1.-scene.range.z);
 let innerPad=work*smoothstep(-.48,2.492,r)*(1.-smoothstep(1.31,3.68,abs(arc.x)));
 // Move the return in depth order. Cross-sections remain ordered
 // through a tight curl, even as the forearm turns in the elbow.
 let settle=1.-0.646*smoothstep(.821,1.26,theta);
 let upperRoll=exp(-sq((along-9.71-side*arc.x*.184)/5.21));
 let radialHead=exp(-sq((along+5.451+side*arc.x*.28)/3.83));
 let pillow=innerPad*(.343*upperRoll+.311*radialHead);
 reach+=sign(along)*pillow*sin(theta)*smoothstep(.93,5.29,h);
 let returnDepth=1.-smoothstep(2.69,8.773,depth);
 depth+=2.071*innerPad*returnDepth*settle-pillow*cos(angle);
 depth+=work*0.524*outer*exp(-sq((along+4.281)/3.072));
 depth+=work*0.121*outer*exp(-sq((along-3.12)/3.93));
 // A rounded bony corner, carried by the ulna. Taper the back of
 // the upper arm towards it instead of swelling the whole hinge.
 let ridge=exp(-sq(arc.x/2.72));
 let landmark=along+.64+.39*tuck;
 let lift=exp(-sq(landmark/2.49));
 let bank=exp(-sq((along-.42)/6.9));
 let step=.91*lift+.35*bank;
 let pointLoad=outer*tuck*ridge;
 let widthLoss=(.407*lift+1.347*bank)*(1.-exp(-sq(along/2.54)));
 reach-=pointLoad*(sign(along)*widthLoss+.28*lift);
 depth-=pointLoad*(step+.538*exp(-sq(landmark/1.069)));
 let squeezed=smoothstep(.78,1.18,theta)*smoothstep(.62,2.9,r)*exp(-sq(h/5.5));
 let origin=(A*vec4f(pivot,1.)).xyz;
 let solved=origin+x*l*(1.+.034*squeezed)+y*reach+z*depth;
 let base=mix(raw,solved,smoothstep(.036,.32,theta)*(1.-smoothstep(7.9,15.87,abs(d.y))));
 // In a full curl the upper edge of the gauntlet meets the biceps
 // above the elbow corrective. Share their friction plane all the
 // way across both cuffs. Blend the pressure out on the far side
 // of the contact and let the displaced padding spread sideways.
 let load=smoothstep(.85,1.106,theta)*smoothstep(5.,8.91,abs(d.y))*(1.-smoothstep(17.96,21.64,abs(d.y)));
 let delta=sign(along)*dot(base-origin,y)-.038;
 let push=load*.5*(sqrt(delta*delta+.163)-delta);
 let flatten=x*(.068*foldSlope(l*.63));
 let q0=base+(sign(along)*y+flatten)*push;
 // Let the forearm seat against the biceps. The area of contact
 // grows up the arm as the crease closes. Keep the gauntlet clear
 // by flattening the cloth and the skin in the same moving frame.
 let travel=dot(q0-origin,y);
 let foldDepth=dot(q0-origin,z);
 // The short side of the bend can touch while the muscle belly
 // and cuff separate. A long pressure field here would tug the
 // biceps into a shelf on the way out of a salute.
 let deep=smoothstep(.981,1.237,theta);
 let force=smoothstep(.671,1.113,theta)*smoothstep(1.67,4.036,foldDepth)
            *(1.-smoothstep(4.82+3.48*deep,10.32+6.43*deep,foldDepth))*(1.-smoothstep(15.22,20.6,abs(d.y)));
 // Carry the compression towards the inside of the elbow over
 // the length of the muscle, then let go before the armband.
 let recede=(1.-deep)*work*smoothstep(-.45,2.351,arc.y)*exp(-sq(arc.x/3.286));
 let high=exp(-sq((along-8.73)/4.94))*(1.-smoothstep(13.3,17.9,along));
 // Release the radius under its long extensor. The flexing
 // tissue slides away from the inside edge of the instrument.
 let low=exp(-sq((along+5.98)/3.399))+.207*exp(-sq((along+2.81)/1.735))
         +.267*smoothstep(.879,1.022,theta)*exp(-sq((along+6.75)/1.314));
 let flexLine=travel+recede*(1.241*high-.929*low-.156*exp(-sq((along-13.16)/2.771)))*smoothstep(.841,4.08,abs(along));
 let seam=closedFold(flexLine,force,.31,2.571+.711*deep);
 let fold=force*.145*sin(.316*dot(q0-origin,x)+.242*foldDepth)*exp(-sq(seam/2.784));
 // Tension on the triceps exposes the point of the ulna. Taper the
 // two sides separately to avoid a single round profile through the bend.
 let bare=1.-.73*scene.range.z;
 let crest=smoothstep(.487,1.029,theta)*outer*bare*exp(-sq(arc.x/3.25));
 let triceps=exp(-sq((along-2.774)/3.024));
 let ulna=exp(-sq((along+4.021)/1.858));
 let chin=exp(-sq((along+1.28)/1.264));
 let polish=crest*(.533*triceps-.163*chin-.113*ulna);
 let slim=crest*(.309*ulna-.372*triceps-.127*chin);
 return q0+y*(seam-travel+slim+fold)+z*polish;
}

// The nickel and enamel travel on the tangent plane of their mount.
// The suit can shear, stretch or wrinkle under them, but the fitting
// has its own orthonormal frame, including during a deep hip fold.
fn fabricAxis(p:vec3f)->vec3f{
 let v=hipAllowance(compliance(p,0u));
 let q=(scene.bones[0]*vec4f(v,1.)).xyz;
 let r=spinePoint(v);
 if(v.y<113.14){
   let a=hipPoint(v,50u,q);
   let b=hipPoint(v,51u,q);
   return roundBack(v,mix(a,b,.5)+r-q);
 }
 return roundBack(v,r);
}
fn fitting(p:vec3f,idx:u32)->vec3f{
 let site=tailoring[idx-44u+select(4u,1u,scene.range.z>.5)];
 let base=site.xyz;
 let ax=vec3f(1.36,0.,0.);
 let ay=vec3f(0.,1.53,1.53*site.w);
 let h=fabricAxis(base+ax)-fabricAxis(base-ax);
 let y=normalize(fabricAxis(base+ay)-fabricAxis(base-ay));
 let z=normalize(cross(h,y));
 let x=cross(y,z);
 let d=p-base;
 return fabricAxis(base)+x*d.x+y*d.y+z*d.z;
}

// Free flight and wrist gestures supply the same chest-local lag as
// the fabric. Project it on the pull normal. The back stop suppresses
// small chatter, and the bearing limits travel under an abrupt drag.
fn zipperSwing(v:vec2f)->vec2f{
 let lag=.5*(scene.response[0].yz+scene.response[1].yz);
 let impulse=max(0.,dot(lag,vec2f(.224,.53)));
 let swing=.188*smoothstep(0.,.008,impulse)*impulse/(.067+impulse);
 let s=sin(swing);let c=cos(swing);
 return vec2f(c*v.x+s*v.y,c*v.y-s*v.x);
}
// Skin the selected garment once. Both shadow and colour use this pass.
// The longer shank belongs to the cut pattern. Both deformation
// and the strain probe must start with the same finished length.
fn cutPosition(p:vec3f,a:u32)->vec3f{
 if((a>=50u&&a<=53u)||a==61u||a==62u){
   return vec3f(p.x,p.y-shankRise*(1.-smoothstep(16.7,45.,p.y)),p.z);
 }
 return p;
}
// Normals use adjacent posed vertices, including nonlinear correctives.
@compute @workgroup_size(128)
fn tailor(@builtin(global_invocation_id) thread:vec3u){
 let id=u32(scene.range.x)+thread.x;
 if(!isGarment(id)){return;}
 let v=patternVertex(id);
 let a=u32(v.n.w);let b=u32(v.c.w);
 if(a==47u){draped[thread.x]=vec4f(v.p.xyz,0.);return;}
 var rest=v.p.xyz;
 if(a==1u&&b==47u){rest+=vec3f(0.,zipperSwing(v.tex.xy)-v.tex.xy);}
 if(a==61u||a==62u){rest=flexSole(rest,a-61u);}
 if(v.tex.w<=-2.&&v.tex.w> -3.&&v.p.w==21.){
   // Flatten the raised ribs into the cloth on the inside of a
   // closing knee. Each point stores its own uncompressed loft.
   let c=dot(scene.bones[a][1].xyz,scene.bones[a+2u][1].xyz);
   let turn=v.tex.x*(6.2831853/33.);
   let dir=vec3f(-cos(turn)*sign(rest.x),0.,sin(turn));
   rest+=dir*(v.tex.w+2.)*(1.-smoothstep(-.45,.556,c));
 }
 var pattern=flexCloth(compliance(rest,a),a);
 if(a==0u||a==50u||a==51u){pattern=vec4f(hipAllowance(pattern.xyz),pattern.w);}
 let p=cutPosition(pattern.xyz,a);
 var q=jointPoint(p,a,b,v.tex.z);
 // A light precision grip compresses the pulp against the moving
 // tangent between the pads. The quadratic shoulder eases into contact.
 // Only the soft tip shells have these weights. Nail plates stay rigid.
 if(v.tex.z>.79&&(a==7u||a==29u||a==18u||a==40u)){
   let plane=scene.padContacts[select(0u,1u,a>=25u)].plane;
   if(dot(plane.xyz,plane.xyz)>.5){
     let side=select(1.,-1.,a==18u||a==40u);
     let h=side*(dot(q,plane.xyz)-plane.w)+.00085;
     let width=mix(.037,.028,scene.range.z);
     let squeeze=select(.25*sq(max(0.,h+width))/width,h,h>width);
     q-=side*plane.xyz*squeeze*smoothstep(.79,.98,v.tex.z);
   }
 }
 // When the thumb opposes, the web gathers into the thenar crease
 // above the closing fingertips. The stitched rim stays on its binding.
 if((a==18u||a==40u)&&v.p.w==20.&&v.tex.w== -5.){
   let T=scene.bones[a];let H=scene.bones[b];let signX=sign(p.x);
   let facing=-signX*dot(T[2].xyz,H[0].xyz);
   let closing=smoothstep(.143,.692,facing);
   let u=v.tex.x*(6.2831853/9.17);let t=v.tex.y/3.9;
   let fold=.5-.5*cos(u-.5);
   let press=closing*max(0.,sin(3.14159265*t))*fold;
   let shift=vec3f(signX*(.705+.068*scene.range.z),.968+.09*scene.range.z,.069+.172*scene.range.z);
   // The soft pad flattens against the shin on contact. Measure the
   // approach in world space so a pulled leg can release it as well.
   let shin=scene.bones[select(52u,53u,a==40u)]*vec4f(signX*11.,28.-.649*shankRise,-1.75,1.);
   let base=H*vec4f(signX*21.45,76.25,4.41,1.);
   let contact=1.-smoothstep(7.08,9.51,distance(shin.xyz,base.xyz));
   let flatten=contact*sin(3.14159265*t)*(.5-.5*sin(u-.48));
   let pad=signX*flatten*(.418+.124*(1.-t)-scene.range.z*.107);
   q+=(H*vec4f(press*shift+vec3f(pad,0.,0.),0.)).xyz;
 }
 if((a==4u||a==26u||a==3u||a==25u)&&p.y>91.2&&p.y<134.51){
   q=crook(p,select(3u,25u,a>=25u),q);
 }
 q=fitLeg(p,a,b,q);
 // Spine and thigh fields overlap the iliac crest. Compose their
 // displacements in pelvic space so neither field stops at the cut.
 if(a==0u&&b==1u){
   q=spinePoint(p);
   if(p.y<113.14){
     let root=(scene.bones[0]*vec4f(p,1.)).xyz;
     let side=select(50u,51u,p.x>0.);
     let seam=.5*(1.-smoothstep(0.,5.89,abs(p.x)));
     q+=mix(hipPoint(p,side,root),hipPoint(p,101u-side,root),seam)-root;
   }
 }
 if((a==50u||a==51u)&&p.y>107.8){
   q+=spinePoint(p)-(scene.bones[0]*vec4f(p,1.)).xyz;
 }
 if(a==0u||a==50u||a==51u){q=roundBack(p,q);}
 if((a==21u||a==43u)&&b==1u){
   let T=scene.bones[select(48u,49u,a==43u)];let A=scene.bones[a];
   let group=select(2u,0u,scene.range.z>.5)+select(0u,1u,a==43u);
   let basis=tailoring[id-u32(tailoring[0][group])];
   let t=v.tex.z;
   let w=t*t*(3.-2.*t);
   let hm=A*vec4f(p*(1.-w)+basis.xyz,1.-w);
   let yk=T*vec4f(p*w-basis.xyz,w);
   let angle=6.2831853*basis.w;
   let r=sin(angle);let f=cos(angle);
   let flex=1.-smoothstep(-.04,.91,dot(A[1].xyz,T[1].xyz));
   let side=sign(p.x);
   let load=flex*smoothstep(-.13,.83,r);
   // The wrist can pass the face while the armhole stays on the
   // anterior fold. Retract its front edge towards the chest on reach,
   // and shorten the top tangents under compression during abduction.
   let reach=-dot(A[1].xyz,T[2].xyz);
   let sideZ=select(-1.,1.,reach>=0.);
   let sweep=select(smoothstep(.05,.68,-reach),smoothstep(.19,.91,reach),reach>=0.);
   let face=f*sideZ;
   let forward=sweep*smoothstep(.04,.84,face);
   let inner=forward*(1.-smoothstep(-.69,.72,r));
   let takeIn=1.78*load+1.08*forward;
   let layBack=.89*load+.932*forward;
   let ax=T[0].xyz*side;let ay=T[1].xyz;let az=T[2].xyz*sideZ;
   let cuff=-A[1].xyz*takeIn+(1.47*ax-1.17*ay-.16*az)*inner;
   let yoke=-ax*layBack+(-.65*ax+.96*ay-.94*az)*inner;
   let cap=(ay*load*.16+az*.21*face*flex)*16.*t*t*(1.-t)*(1.-t);
   let low=1.-smoothstep(-1.,.82,r);
   let slip=sweep*(low*(.55+.89*face)+.65*(1.+face));
   // Slide the hidden gusset along the ribs on a forward reach.
   let abduction=-dot(ax,A[1].xyz);
   let pressure=smoothstep(.012,.425,reach)*(1.-smoothstep(-.093,.519,abduction));
   let ease=pressure*(1.-smoothstep(-.975,.09,r))*(1.+.49*f)*(1.-smoothstep(.01,.438,flex));
   let edge=(-ax+.945*ay-.46*az)*slip+(-1.61*ax+.761*ay-.26*az)*ease;
   q=hm.xyz+yk.xyz+3.*t*(1.-t)*mix(cuff,yoke,t)+cap+edge*w;
   // Cut the sleeve on the bias under the arm. As the arm lifts,
   // the long side takes the diagonal from the hem down towards the
   // ribs. Keep the outside patch and the rolled edge on their frames.
   let chest=scene.bones[1];
   let outwards=-side*dot(chest[0].xyz,A[1].xyz);
   let taut=smoothstep(.18,.898,outwards);
   let under=smoothstep(0.119,0.93,-r);
   let easeOut=taut*under*smoothstep(0.188,0.915,t);
   let pull=side*chest[0].xyz*0.29-chest[1].xyz*0.614;
   q+=pull*easeOut*(1.-0.321*scene.range.z);
   // With the elbow beside the ribs the inner sleeve has less room
   // than the rolled hem. Slide the concealed end into the armhole
   // along the chest frame, leaving the hem and upper cap stationary.
   let settled=(1.-smoothstep(.127,.735,outwards))*
            smoothstep(.44,.882,dot(chest[1].xyz,A[1].xyz));
   q-=side*chest[0].xyz*(1.426*under*settled*w*(1.-scene.range.z));
 }
 if(a<2u&&p.y>121.4&&abs(p.x)>4.62){
   let sigma=smoothstep(124.1,141.2,p.y)*smoothstep(5.61,14.25,abs(p.x));
   let cavity=1.-smoothstep(6.48,13.3,abs(p.z));
   let offset=(scene.bones[select(48u,49u,p.x>0.)]-scene.bones[1])*vec4f(p,1.);
   q+=offset.xyz*(sigma*cavity*.504);
 }
 if(a>=44u&&a<=46u){q=fitting(p,a);}
 draped[thread.x]=vec4f(q,pattern.w);
}

// Locate the moving side panel directly on its two-dimensional chart.
// Four local projections track the nearest point in the deformed cloth.
// Both axes use centimetres, including on the diagonal near the yoke.
fn ribSurface(base:u32,site:vec2f,probe:vec3f)->vec4f{
 var st=site;
 var band=vec4f(0.);
 for(var i=0;i<5;i++){
   st=clamp(st,vec2f(46.,275.),vec2f(147.,362.));
   let c=vec2u(st);let f=fract(st);
   let id=base+c.x+193u*c.y;
   let p=draped[id].xyz;
   let a=draped[id+1u].xyz;
   let b=draped[id+193u].xyz;
   let q=draped[id+194u].xyz;
   let d=probe-mix(mix(p,a,f.x),mix(b,q,f.x),f.y);
   let u=mix(a-p,q-b,f.y);let v=mix(b-p,q-a,f.x);
   let n=cross(u,v);
   let z=1./max(1e-9,dot(n,n));
   st+=clamp(vec2f(dot(cross(d,v),n),dot(cross(u,d),n))*z,vec2f(-6.),vec2f(6.));
   band=vec4f(n,dot(n,d))*sqrt(z);
 }
 return band;
}
@compute @workgroup_size(128)
fn armholes(@builtin(global_invocation_id) inv:vec3u){
 let side=select(-1.,1.,inv.y==1u);
 let slot=7u+select(2u,0u,scene.range.z>.5)+inv.y;
 let grid=vec4u(tailoring[slot]);
 if(inv.x>=grid.z*grid.w){return;}
 let uv=vec2f(vec2u(inv.x%grid.z,inv.x/grid.z))/vec2f(grid.zw-vec2u(1u));
 let r=-sin(6.2831853*uv.x);
 if(r<=.08||uv.y<=.19){return;}
 let chest=scene.bones[1];let arm=scene.bones[21u+22u*inv.y];
 let lift=-dot(arm[1].xyz,chest[0].xyz)*side;
 let rise=-dot(arm[1].xyz,chest[1].xyz);
 // When the elbow lowers the lining folds inside the torso. Release
 // the tension before that hidden side turns back on itself.
 let forward=abs(dot(arm[1].xyz,chest[2].xyz));
 let loaded=smoothstep(.156,.805,lift+.317*max(.0,rise))*smoothstep(-.577,-.028,rise);
 let load=loaded*(1.-smoothstep(.387,.866,forward)*scene.range.z);
 if(load<=.0001){return;}
 let id=grid.y+inv.x-u32(scene.range.x);
 let src=draped[id];let p=src.xyz;
 let delta=p-chest[3].xyz;
 let h=dot(delta,chest[1].xyz);let z=dot(delta,chest[2].xyz);
 let uv0=vec2f(96.-(z+.32)*4.623,202.+(h-86.68)*2.756);
 let wall=ribSurface(grid.x-u32(scene.range.x),uv0,p)*side;
 let s=smoothstep(.08,.708,r)*smoothstep(.19,.51,uv.y)*load;
 // Let the cloth turn onto the torso at a shallow angle. Limit the
 // correction to the overlap. The cuff and cap stay on the upper arm.
 let d=wall.w-mix(.114,.097,scene.range.z);
 let k=clamp((1.724-d)/3.03,0.,1.051);
 let fillet=(1.306-.106*scene.range.z)*k*k*(1.-smoothstep(1.46,3.515,-d));
 draped[id]=vec4f(p+s*fillet*wall.xyz,src.w);
}

// Opposing textile surfaces in a tight hip fold. Work in a 5 mm
// grid fixed to the thorax, independent of the camera and of spin.
// Each cell keeps the furthest point on the chest and the closest
// point on either thigh. Include trim so a zipper cannot cut through.
@group(0) @binding(28) var<storage,read_write> reliefDepth:array<atomic<u32>>;
@group(0) @binding(29) var<storage,read_write> reliefField:array<f32>;
fn reliefNode(i:vec2u)->u32{return i.x+96u*i.y;}
fn clothFrame(p:vec3f)->vec3f{
 let chest=scene.bones[1];
 let q=p-chest[3].xyz;
 return vec3f(dot(q,chest[0].xyz)*2.+47.5,dot(q,chest[1].xyz)*2.-218.5,dot(q,chest[2].xyz));
}
fn foldLayer(a:u32,h:f32)->u32{
 if(a<2u&&h>108.5&&h<146.){return 1u;}
 if((a==50u||a==51u)&&h>43.&&h<83.){return 2u;}
 return 0u;
}
@compute @workgroup_size(128)
fn sampleFold(@builtin(global_invocation_id) inv:vec3u){
 let id=u32(scene.range.x)+inv.x;
 if(!isGarment(id)){return;}
 let v=patternVertex(id);
 let layer=foldLayer(u32(v.n.w),v.p.y);
 if(layer==0u||v.p.z<=.04){return;}
 let p=clothFrame(draped[inv.x].xyz);
 if(any(p.xy<vec2f(0.))||any(p.xy>=vec2f(95.,79.))){return;}
 let origin=vec2u(p.xy);
 let height=select(p.z,-p.z,layer==2u);
 for(var j=0u;j<4u;j++){
   let cell=origin+vec2u(j&1u,j>>1u);
   let delta=vec2f(cell)-p.xy;
   // A parabolic footprint gives sub-cell travel between samples.
   let d=max(.0,64.+height-.096*dot(delta,delta));
   atomicMax(&reliefDepth[2u*reliefNode(cell)+layer-1u],u32(d*65536.));
 }
}
@compute @workgroup_size(8,8)
fn shapeFold(@builtin(global_invocation_id) inv:vec3u){
 let k=reliefNode(inv.xy);
 var force=0.;
 // Distribute pressure over the soft tissue beneath the garment.
 // The compact support keeps compression local to each contact.
 for(var y=-10;y<=10;y++){
   for(var x=-10;x<=10;x++){
     let node=vec2i(inv.xy)+vec2i(x,y);
     if(any(node<vec2i(0))||any(node>=vec2i(96,80))){continue;}
     let i=2u*reliefNode(vec2u(node));
     let front=atomicLoad(&reliefDepth[i]);
     let back=atomicLoad(&reliefDepth[i+1u]);
     let overlap=f32(front+back)/65536.-128.+.099;
     let spread=max(0.,1.-f32(x*x+y*y)/116.);
     force=max(force,overlap*spread*spread);
   }
 }
 reliefField[k]=force;
}
fn quadratic(x:f32)->vec3f{
 return vec3f(.5*sq(.5-x),.75-x*x,.5*sq(.5+x));
}
@compute @workgroup_size(128)
fn fitFold(@builtin(global_invocation_id) inv:vec3u){
 let id=u32(scene.range.x)+inv.x;
 if(!isGarment(id)){return;}
 let v=patternVertex(id);let h=v.p.y;
 let layer=foldLayer(u32(v.n.w),h);
 if(layer==0u||v.p.z<=.04){return;}
 let point=draped[inv.x];
 let p=clothFrame(point.xyz).xy;
 if(any(p<vec2f(1.))||any(p>=vec2f(94.,78.))){return;}
 let loc=floor(p+.5);
 let u=quadratic(p.x-loc.x);let w=quadratic(p.y-loc.y);
 let base=reliefNode(vec2u(loc)-1u);
 var gap=0.;
 for(var j=0u;j<3u;j++){
   let k=base+j*96u;
   gap+=w[j]*dot(u,vec3f(reliefField[k],reliefField[k+1u],reliefField[k+2u]));
 }
 if(gap<.00001){return;}
 let chest=smoothstep(108.5,118.5,h)*(1.-smoothstep(139.,146.,h));
 let thigh=smoothstep(43.,54.,h)*(1.-smoothstep(76.5,83.,h));
 let share=select(-.618*chest,.382*thigh,layer==2u);
 let load=smoothstep(.04,3.85,v.p.z)*min(3.27,gap);
 let q=point.xyz+scene.bones[1][2].xyz*(share*load);
 draped[inv.x]=vec4f(q,max(point.w,.63*min(1.,load)));
}

// Raised piping keeps a round section as it twists and compresses.
// First recover the moving centre and the first two circular harmonics.
// The second dispatch can then use both neighbours, including across
// workgroup boundaries, without reading and writing the same positions.
struct SeamFrame {
 centre:vec4f, x:vec4f, y:vec4f
}
@group(0) @binding(19) var<storage,read> sections:array<vec4u>;
@group(0) @binding(20) var<storage,read_write> mandrel:array<SeamFrame>;
@compute @workgroup_size(64)
fn sectionFrames(@builtin(global_invocation_id) inv:vec3u){
 let i=inv.x;
 if(i>=arrayLength(&sections)){return;}
 let stations=sections[i];let start=stations.x-u32(scene.range.x);
 let n=stations.y&255u;
 // A tooth has a foot on one tape and a head over the opposite
 // tape. Evaluate its mount once. The next pass will use the two
 // adjacent mounts to align the metal with the deformed zip.
 if(n==0u){
   let base=vec3f(0.,vec2f(stations.zw)/65536.);
   let width=vec3f(.422,0.,0.);
   let x=normalize(fabricAxis(base+width)-fabricAxis(base-width));
   let step=f32(stations.y>>18u)/32768.;
   mandrel[i]=SeamFrame(vec4f(fabricAxis(base),step),vec4f(x,0.),vec4f(base,0.));
   return;
 }
 let w=6.283185307/f32(n);
 let origin=draped[start].xyz;
 var axisX=vec3f(0.);var axisY=vec3f(0.);var centre=vec3f(0.);
 for(var j=1u;j<n;j++){
   let p=draped[start+j].xyz-origin;
   let angle=f32(j)*w;
   axisX+=p*cos(angle);
   axisY+=p*sin(angle);
   centre+=p;
 }
 let r=f32(stations.y>>8u)/65536.;
 let k=2./f32(n);
 mandrel[i]=SeamFrame(vec4f(origin+centre/f32(n),r),vec4f(axisX*k,0.),vec4f(axisY*k,0.));
}
@compute @workgroup_size(64)
fn layWelts(@builtin(global_invocation_id) inv:vec3u){
 let i=inv.x;
 if(i>=arrayLength(&sections)){return;}
 let stations=sections[i];let start=stations.x-u32(scene.range.x);
 if((stations.y&255u)==0u){
   let here=mandrel[i];
   let p=here.centre.xyz;
   let before=mandrel[select(i-1u,i,(stations.y&65536u)!=0u)].centre.xyz;
   let after=mandrel[select(i+1u,i,(stations.y&131072u)!=0u)].centre.xyz;
   let tangent=after-before;
   if(dot(tangent,tangent)<1e-10){return;}
   let y=normalize(tangent);
   let z=normalize(cross(here.x.xyz,y));
   let x=cross(y,z);
   let a=distance(before,p);let b=distance(after,p);
   let space=select(min(a,b),max(a,b),min(a,b)<1e-6);
   let seat=clamp(space/here.centre.w,.17,1.);
   let count=(stations.y>>8u)&255u;
   for(var j=0u;j<count;j++){
     let d=draped[start+j].xyz-here.y.xyz;
     draped[start+j]=vec4f(p+x*d.x+y*(seat*d.y)+z*d.z,0.);
   }
   return;
 }
 let here=mandrel[i];let prev=mandrel[stations.z];let next=mandrel[stations.w];
 let p=here.centre.xyz;let radius=here.centre.w;
 var a=p-prev.centre.xyz;var b=next.centre.xyz-p;
 if(stations.z==i){a=b;}if(stations.w==i){b=a;}
 let l=min(length(a),length(b));
 if(l<.00001||radius<.00001){return;}
 let u=normalize(a);let v=normalize(b);
 let d=dot(u,v);
 if(d<-.999){return;}
 let tangent=normalize(u+v);
 // Least-squares rotation of the deformed section in the normal plane.
 let x=here.x.xyz;let y=here.y.xyz;
 let blendX=.62*x+.19*(prev.x.xyz+next.x.xyz);
 let blendY=.62*y+.19*(prev.y.xyz+next.y.xyz);
 let guide=blendX+cross(blendY,tangent);
 let basis=cross(tangent,guide);
 if(dot(basis,basis)<1e-13){return;}
 let Y=normalize(basis);let X=cross(Y,tangent);
 let area=abs(dot(tangent,cross(x,y)));
 let chord=max(length(x),length(y));
 let thickness=area/max(chord,1e-6);
 let squeeze=mix(.41,1.,smoothstep(.032,.827,thickness/radius));
 let corner=.668*l*sqrt((1.+d)/max(.0001,1.-d));
 let r=min(radius*squeeze,corner);
 let n=stations.y&255u;
 let w=6.283185307/f32(n);
 for(var j=0u;j<=n;j++){
   let angle=f32(j)*w;
   let q=p+(X*cos(angle)+Y*sin(angle))*r;
   draped[start+j]=vec4f(q,draped[start+j].w);
 }
}
fn facialSkin(m:f32)->bool{return m==1.||m==11.;}
fn skinSlot(i:u32)->u32{return u32(scene.range.y-scene.range.x)+i;}
fn posed(i:u32)->vec3f{
 if(isGarment(i)){return garment[i-u32(scene.range.x)].xyz;}
 let v=patternVertex(i);
 if(facialSkin(v.p.w)){return garment[skinSlot(i)].xyz;}
 return jointPoint(v.p.xyz,u32(v.n.w),u32(v.c.w),v.tex.z);
}
// As the upper lip clears the incisal edge, it rolls up further than
// the lower lip rolls down. Phase the motion with the jaw and cheeks.
fn smileArc(joy:f32,jaw:f32)->f32{
 // Spread incisor exposure through the middle of the expression.
 // Keep a quiet range at the beginning for a closed-lip smile.
 let reveal=smoothstep(.337,1.01,joy);
 let free=smoothstep(.03,.252,jaw+.115*joy);
 return reveal*(.845+.155*free);
}
// Set crown height once in head space. Return displacement and the
// vertical scale of the differential. The skull, scalp, short fibres and
// simulated lengths share this map, including both shadow passes.
fn crownHeight(h:f32)->vec2f{
 let t=clamp((h-163.83)/8.49,0.,1.);
 let a=0.678;
 return vec2f(a*t*t*(3.-2.*t),1.-(6.*a/8.49)*t*(1.-t));
}
fn animateVertex(a:Vertex)->Out{
 var o:Out;
 o.joint=u32(a.n.w);
 var p=a.p.xyz;
 var normal=a.n.xyz;
 let m=i32(a.p.w);
 if(m==12){p=patternVertex(u32(a.tex.x)).p.xyz;}
 let mouthAnchor=p;
 let bone=scene.bones[u32(a.n.w)]*(1.-a.tex.z)+scene.bones[u32(a.c.w)]*a.tex.z;
 let anchor=p.xy;
 if((m==1&&a.tex.w>0.)||m==11||m==12||m==5||m==10){
   let x=abs(p.x);let y=p.y;
   let frontSide=smoothstep(1.8,5.4,p.z);
   // Follow the cheek up and back. The mouth opening and the corner
   // displacement are separate so a lip closure is still a smile.
   let smile=clamp(scene.pose.w,-.75,1.)*frontSide;
   let joy=max(0.,smile);
   let asym=scene.facePose.w*sign(p.x);
   // End the opening just inside the last shared corner vertex.
   let run=select(2.411,scene.lipBorder[1].w,scene.lipBorder[0].w>.5);
   let u=min(1.,x/run);
   let outer=1.-smoothstep(run+.061,5.38,x);
   let arch=u*u*(1.194-.134*u-.06*u*u);
   let side=1.+.154*asym+.087*sign(p.x)*joy;
   let line=154.04+.053*exp(-sq((x-.76)/.52))-.078*exp(-sq((x-1.94)/.58));
   let dy=y-line;
   let band=exp(-sq(dy/1.81));
   let corner=arch*outer*band;
   let cheek=exp(-sq((x-3.64)/1.886)-sq((y-157.45)/2.13));
   let dimple=exp(-sq((x-2.661)/.517)-sq((y-154.12)/.576));
   let lip=max(0.,1.-u*u);
   let lower=select(select(0.,1.,m==11),.5-.5*a.tex.w,m==12);
   let jaw=scene.facePose.x*frontSide*smoothstep(147.9,150.,p.y);
   let chin=1.-smoothstep(150.45,153.81,y);
   let parted=smileArc(joy,jaw);
   let pull=joy*(.886+.114*joy);
   let cornerLift=pull*(.67+.115*parted)+min(0.,smile)*.34;
   let cupid=exp(-sq((x-.753)/.524));
   let lift=cornerLift*side*corner+joy*(.027*lip-.033*cupid-.012*exp(-sq(x/.418)))*band*outer;
   // The seam lifts across the incisors. The centre of the upper lip
   // lags behind the commissures. Let the lower lip follow the arch.
   let peak=.093*exp(-sq((x-1.24)/.73))+.046*exp(-sq(x/.546));
   let roll=((.459+peak)*parted+.166*jaw+.14*jaw*(1.-parted))*lip*(1.-.154*u*u)*exp(-sq(dy/2.347));
   let bottom=(.155*parted+.068*jaw)*lip*exp(-sq(dy/2.754));
   let drop=jaw*mix((.748-.361*joy)*lip,.532,chin);
   let thin=dy*exp(-sq(dy/1.61))*outer*joy*(.644+.356*joy);
   let bow=exp(-sq((x-.67)/.618))*exp(-sq((dy-.39)/.93));
   let relax=lower*parted*smoothstep(0.,.236,lip)*(.076*exp(-sq((x-1.129)/.539))-.019*exp(-sq(x/.626)))*band;
   // Both margins take the same strain at closure. Away from the
   // seam the deeper cushion of the lower lip thins more as it spreads.
   let freeLower=lower*smoothstep(0.,.23,lip)*smoothstep(.044,.204,abs(dy));
   p.y+=lift+mix(roll,-drop-bottom,lower)-thin*mix(.146,.392,freeLower)-relax;
   p.z-=joy*(.034*bow+.035*lip*exp(-sq((dy-.44)/.517)));
   let joyLift=joy*side;
   let cushion=exp(-sq((x-3.58)/1.685)-sq((y-158.775)/1.255));
   p.y+=cheek*(joyLift*.566+.128*scene.facePose.y*frontSide)+.141*joyLift*cushion;
   // A soft fold starts beside the alar wing. At the end near the
   // lip corner the cheek slides over the outside of the crease.
   let foldX=x-(2.386-.389*(y-155.)-.147*sq(y-155.));
   let foldMask=joyLift*exp(-sq((y-155.06)/1.187));
   p.z+=foldMask*(.162*exp(-sq((foldX-.439)/.74))-.087*exp(-sq(foldX/.252)));
   let wing=exp(-sq((x-1.196)/.69)-sq((y-156.69)/.744));
   let pad=exp(-sq((x-2.191)/1.047)-sq((y-156.087)/1.341));
   p.y+=joyLift*(.104*wing+.11*pad);
   p.x+=joyLift*sign(p.x)*smoothstep(0.,.57,x)*(.104*wing+.122*pad);
   p.z+=joyLift*(.013*pad-.068*wing);
   p.x+=sign(p.x)*(pull*(.549-.012*joy)*u*outer*band*side+.157*cheek*joyLift);
   // The outer corners travel around the arch, while the lower
   // vermilion remains outside the incisal edge.
   // Below the lower lip the skin rolls over the bony chin. Fade
   // retraction at that support, keeping the moving lining inside.
   let bound=.643+.357*smoothstep(-1.268,-.542,dy);
   let returnZ=mix(.417,mix(.417,.308,parted)*bound,lower*smoothstep(0.,.372,lip));
   p.z+=-pull*(.842*corner+returnZ*lip*band)+joyLift*(.393*cheek-.118*dimple+.203*cushion);
   // The marginal tissue slides along the front of the upper teeth
   // as the red lip thins and the corners move back over the arch.
   let support=(1.-smoothstep(1.196,2.224,x))*(.292+.067*exp(-sq((x-.833)/.783)));
   p.z+=pull*support*exp(-sq(dy/.622));
   // Release the lower margin towards the incisors as the jaw opens.
   let retreat=lower*jaw*(1.-parted)*.176*lip;
   p.z-=retreat*exp(-sq(dy/1.032));
   let pout=max(-smile,0.)*lip;
   p.z+=.092*pout*exp(-sq(dy/.773));
   p.z-=lower*jaw*(.111*lip+.133*chin);
   // Keep a rounded section as the smile spreads. The coloured
   // edges carry the neighbouring skin with them, then the shape
   // fades over the cheek. Both arcs start at the welded seam.
   if(scene.lipBorder[0].w>.5 && joy>0.){
     let lateral=exp(-sq((x-1.976)/.833));
     let travel=pull*lateral*exp(-sq(dy/1.03))*smoothstep(.088,.86,x);
     p.x-=sign(p.x)*travel*.081;
     p.z+=travel*.148;
     let edgeBend=parted*exp(-sq(dy/.396))*lip;
     p.y+=edgeBend*mix(.043*exp(-sq(x/.466))-.022*exp(-sq((x-1.169)/.51)),.018,lower);
     p.z-=.041*edgeBend*exp(-sq(x/.635));
     p.z+=parted*.060*exp(-sq((dy-.587)/.398)-sq(x/.964))*lip;
     if((m==1||m==11) && x<2.61 && y>150.96 && y<157.06){
       let puv=a.tex.xy*1254.;
       let f=clamp((puv.x-639.)*.5+80.,0.,159.999);
       let i=u32(f);
       let border=mix(scene.lipBorder[i].xyz,scene.lipBorder[i+1u].xyz,fract(f));
       let length=abs(puv.y-border.z);
       let h=max(0.,length-.16);
       let wing=exp(-sq((x-1.685)/.692));
       let width=mix(48.,64.,lower)-12.*smoothstep(.78,2.40,x);
       let rollT=h/(.506*width);
       let bend=rollT*exp(.5-.5*sq(rollT));
       let relax=h/(width*1.17);
       let spread=relax*exp(.5-.5*sq(relax));
       let vertical=mix(.054+.083*wing,-.149+.044*wing,lower);
       let rollOut=mix(.013+.056*wing,.088-.056*wing,lower);
       let strain=pull*(1.-smoothstep(1.76,2.553,x))*(1.-smoothstep(103.,157.,length));
       p.y+=strain*vertical*spread;
       p.z+=strain*rollOut*bend;
     }
   }
   if(m==12){
     // The rim uses exactly the same vertex and expression as the
     // skin. Roll around the teeth before following the mandible.
     let row=a.tex.y;
     let delta=p-mouthAnchor;
     let along=1.-clamp(row/6.,0.,1.);
     let above=1.-smoothstep(6.,12.,row);
     let mandible=lower*(1.-smoothstep(15.,20.,row));
     let slide=mandible*smoothstep(5.5,9.,row)*(1.-smoothstep(2.74,3.13,abs(a.p.x)));
     p=a.p.xyz+delta*vec3f(along,above,along);
     // As the corner moves back, the lateral wall follows it into
     // the buccal space. Keep the two flaps touching at the seam.
     let turn=smoothstep(run*.813,run*.964,x)*pull;
     // The inside of the lower lip rolls below the upper dental
     // arch during a broad smile. Follow the arch back through
     // the thin corners where the two side walls meet.
     p.z-=retreat*min(row/4.5,1.)*(1.-smoothstep(7.,10.5,row));
     let flank=exp(-sq((x-1.884)/.669))+.454*exp(-sq((x-1.036)/.68));
     let rollIn=(.101+.071*exp(-sq((row-7.8)/1.08)))*(1.-.292*smoothstep(1.972,2.337,x));
     p.z-=pull*lower*flank*rollIn*min(row/5.,1.)*(1.-smoothstep(8.,11.6,row));
     p.z-=.39*turn*min(row/6.,1.)*(1.-smoothstep(12.,20.,row));
     p.y-=(.654*jaw+.065*parted)*mandible*(1.-above);
     p.z-=(.173*jaw+.067*parted+.058*pull*exp(-sq((row-9.2)/1.568)))*slide;
   }
   let brow=exp(-sq((y-162.92)/.98)-sq((x-2.73)/2.29))*frontSide;
   let pinch=scene.facePose.z*exp(-sq((y-162.68)/1.06)-sq((x-1.44)/1.17))*frontSide;
   p.y+=brow*(scene.fx.w*.373+.244*asym+.248*joy*(1.-1.27*smoothstep(1.71,3.549,x)))-.158*pinch;
   p.x-=sign(p.x)*.159*pinch;
   p.z+=pinch*.084;
   p.y+=.088*scene.facePose.y*frontSide*exp(-sq((x-1.17)/.66)-sq((y-157.)/.82));
 }
 if((m==1||m==5||m==10)&&p.z>4.){
   if(m==1 && abs(a.p.y-160.95)<1.66 && abs(abs(a.p.x)-3.03)<1.635){
     let x=abs(a.p.x)*62.;
     let y=580.+(161.-a.p.y)*62.;
     let edges=opening(x,a.p.x);
     p.z+=ridge(y,edges);
   }
   // The lower palpebral margin follows the cheek during a smile. Deform all
   // three surfaces together so the tear line and lower lashes stay attached.
   if(abs(anchor.y-161.)<1.94 && abs(abs(anchor.x)-3.03)<1.86){
     // As the eye turns, the cap displaces the tissue touching it.
     // The same displacement is applied at each lash root.
     let root=p.xy;
     let eyeUV=(root-vec2f(sign(root.x)*3.008,161.032))*vec2f(1.72222,-1.72222);
     let look=eyeUV-gazeAt(root.x);
     let newD=.094*exp(-.96*dot(look,look));
     let restD=.094*exp(-.96*dot(eyeUV,eyeUV));
     p.z+=newD-restD;
     let slope=vec2f(-3.307,3.307)*(newD*look-restD*eyeUV);
     if(m==1){normal=normalize(normal-normal.z*vec3f(slope,0.));}
   }
   if((m==1||m==10)&&abs(anchor.y-161.)<1.38&&abs(abs(anchor.x)-3.008)<1.7){
     let contour=eyeContour(p.xy);
     let x=abs(anchor.x)*62.;
     let y=580.+(161.-anchor.y)*62.;
     let edges=opening(x,anchor.x);
     let high=edges.x-y;
     let low=y-edges.y;
     let lidMask=(1.-smoothstep(4.,34.,high))*(1.-smoothstep(3.,26.,low));
     let lidSeat=-.031+ridge(y,edges)+.011*exp(-sq((low+.52)/3.07));
     let mount=select(lidSeat,.0,m==10);
     p.z=mix(p.z,contour.x+mount,contour.y*lidMask);
     // The lower margin rounds off before the lashes emerge. Close
     // the inner end over the tear duct as the skin curves into the
     // nose. This displacement affects the wet surface and socket.
     let t=lidU(x);
     let inlet=exp(-sq((t-.128)/.103)-sq((low+4.2)/15.));
     // Fade out into the bridge before this correction's support
     // ends. A clipped depression makes a triangular nick in the duct.
     let nose=smoothstep(81.,105.,x);
     p.z-=.061*inlet*nose*(1.-.39*smoothstep(2.,19.,low));
     if(m==10){
       let open=clamp((y-edges.x)/max(.01,edges.y-edges.x),0.,1.);
       let pad=exp(-sq((t-.071)/.041)-sq((open-.594)/.357));
       let fold=exp(-sq((t-.122-.013*sin(open*5.9))/.021)-sq((open-.544)/.429));
       p.z+=.036*(pad+.54*fold)*smoothstep(1.,16.,edges.y-edges.x);
     }
     if(m==1){
       let aperture=smoothstep(2.,16.,edges.y-edges.x);
       let cheek=exp(-sq((low-13.2)/9.02));
       let shelf=smoothstep(-6.36,3.55,low)*exp(-sq((low-2.67)/9.82));
       let turn=1.-smoothstep(.098,.296,t)+smoothstep(.794,.99,t);
       let upper=smoothstep(-6.17,-1.89,high)*exp(-sq((high-.942)/9.86));
       let gate=smoothstep(98.,124.,x)*(1.-smoothstep(259.,280.,x));
       let roll=.052*shelf+.029*upper+.033*cheek;
       p.z+=gate*(roll+turn*(.042*shelf+.014*upper))*(.41+.59*aperture);
     }
   }
   if(m==1&&abs(anchor.y-161.)<1.939&&abs(abs(anchor.x)-3.14)<1.83){
     let x=abs(anchor.x)*62.;
     let y=580.+(161.-anchor.y)*62.;
     let form=palpebralShape(x,y,anchor.x,opening(x,anchor.x));
     p.y+=form.x;
     p.z+=form.y;
   }
   let restY=p.y;
   // Only the lower, lateral lid bunches against the cheek. Apply the
   // same deformation to the lash margin and the visible corneal cap.
   let focus=exp(-sq((abs(anchor.x)-3.18)/1.245)-sq((restY-160.411)/.588));
   let joy=max(0.,scene.pose.w);
   let press=.118*scene.facePose.y+.076*joy;
   let lid=exp(-sq((abs(anchor.x)-3.132)/1.16)-sq((restY-161.564)/.884));
   p.y+=press*focus-.032*joy*lid;
   p.z+=.124*press*focus;
   // Smile compression rounds the lower margin. Evaluate in the same
   // attachment space as the lash bed, before expression displacements.
   if(abs(anchor.y-161.)<1.67 && abs(abs(anchor.x)-3.51)<2.01){
     let h=62.*abs(anchor.x);
     let w=580.+62.*(161.-anchor.y);
     let sep=w-opening(h,anchor.x).y;
     let eyePad=smoothstep(101.,148.,h)*(1.-smoothstep(241.,286.,h));
     let relief=.032*exp(-sq((sep-13.)/10.46))-.008*exp(-sq((sep-26.)/7.24));
     let end=h-277.;
     let bunch=exp(-sq((end-26.)/21.))*smoothstep(0.,18.,end);
     let fan=.012*exp(-sq((w-591.-end*.48)/4.9))+.008*exp(-sq((w-579.+end*.103)/4.35));
     p.z+=(.686*joy+.314*scene.facePose.y)*(eyePad*relief-bunch*fan);
   }

 }
 if(m==15){
   let opening=scene.facePose.x;
   let release=smileArc(max(0.,scene.pose.w),opening);
   p.y-=select(.654,.346,a.tex.w<0.)*opening+.065*release;
   p.z-=.173*opening+.067*release;
 }
 // Grade the bridge, philtrum and chin separately. The lip margins
 // and bite share one translation. Both eyes retain a circular cornea.
 if(o.joint==2u && p.y<160.126){
   let front=smoothstep(.433,5.81,p.z);
   let lift=0.3670*(1.-smoothstep(157.356,160.126,p.y))
           +0.2390*(1.-smoothstep(155.284,157.043,p.y))
           +0.0990*(1.-smoothstep(150.367,152.193,p.y));
   let bind=select(1.,1.-a.tex.z,a.c.w==1.);
   p.z-=0.1010*smoothstep(7.559,10.641,p.z)*smoothstep(155.428,157.163,p.y)*(1.-smoothstep(158.011,160.126,p.y));
   p.y+=lift*front*bind;
 }
 if(o.joint==2u && p.y>163.83){
   let fit=crownHeight(p.y);
   p.y-=fit.x;normal.y/=fit.y;
 }
 o.w=jointPoint(p,u32(a.n.w),u32(a.c.w),a.tex.z);
 o.pos=scene.vp*vec4f(o.w,1.);
 o.n=(bone*vec4f(normal,0.)).xyz;
 o.c=a.c.xyz; o.uv=vec3f(a.tex.xy,a.tex.w);o.mat=m;o.rest=a.p.xyz;o.clothWidth=a.tex.w;
 return o;
}
// Resolve the skin once per animation step. The normals then follow
// the moving cheeks, chin, eyelids and neck on both sides of every
// vertex, including the join under the ears and the lip corners.
@compute @workgroup_size(128)
fn animateSkin(@builtin(global_invocation_id) thread:vec3u){
 let id=thread.x;
 let a=patternVertex(id);
 if(!facialSkin(a.p.w)){return;}
 let p=animateVertex(Vertex(a.p,a.n,a.c,a.tex)).w;
 draped[skinSlot(id)]=vec4f(p,0.);
}
// Each follicle travels across a deforming lid. Start in the neutral
// chart, invert its 2-D derivatives and use the selected triangle's
// weights on the already animated face. No estimated lash-root depth.
fn bristleSkin(a:Vertex)->Out{
 let hi=a.tex.w>0.;
 let x=abs(a.tex.x)*62.;
 let close=eyelid(a.tex.x);
 let rim=lidArcs(x,a.tex.x);let edges=opening(x,a.tex.x);
 let dz=select(edges.y-rim.y,edges.x-rim.x,hi);
 let xy=a.tex.xy-vec2f(0.,dz/62.);
 // Each lash carries a local chart coordinate and the absolute
 // start of that eye's dense patch. The row step and pitch come
 // from a fourfold subdivision of 55 by 47 facial cells.
 let pitch=219u;
 let origin=u32(a.c.z);
 var cell=a.c.xy+vec2f(0.,-1.304*dz);
 for(var iteration=0;iteration<2;iteration++){
   let estimate=vec2u(floor(cell));
   let idx=origin+estimate.x+estimate.y*pitch;
   let A=patternVertex(idx).p.xy;
   let u=patternVertex(idx+1u).p.xy-A;
   let v=patternVertex(idx+pitch).p.xy-A;
   let h=xy-A;
   cell=vec2f(estimate)+vec2f(h.x*v.y-h.y*v.x,u.x*h.y-u.y*h.x)/(u.x*v.y-u.y*v.x);
 }
 let lo=vec2u(floor(cell));let m=fract(cell);
 let key=skinSlot(origin+lo.x+lo.y*pitch);
 let east=m.x>m.y;
 let corner=garment[key].xyz;
 let diagonal=garment[key+pitch+1u].xyz;
 let other=garment[key+select(pitch,1u,east)].xyz;
 let anchor=(1.-max(m.x,m.y))*corner+min(m.x,m.y)*diagonal+abs(m.x-m.y)*other;
 let side=select(-1.,1.,east);
 let N=normalize(side*cross(other-corner,diagonal-corner));
 let tilt=mix(scene.lidRest.x,1.,close);
 let theta=select(-.061*close,tilt*(1.001-.221*smoothstep(209.,277.,x)-.196*(1.-smoothstep(108.,146.,x))),hi);
 let rot=mat2x2f(cos(theta),sin(theta),-sin(theta),cos(theta));
 let hf=mat3x3f(scene.bones[2][0].xyz,scene.bones[2][1].xyz,scene.bones[2][2].xyz);
 let p=a.p.xyz-vec3f(a.tex.xy,abs(a.tex.w));
 let offset=hf*vec3f(p.x,rot*p.yz);
 let normal=hf*vec3f(a.n.x,rot*a.n.yz);
 var o:Out;
 // Even if the lid rolls up into a tight squeeze, emerge outside
 // the skin before curving towards the adjacent lashes.
 let distanceAlong=length(p);
 let rise=max(0.,min(.037,.287*distanceAlong)-dot(N,offset));
 // A follicle starts within the skin. Lift the first exposed shaft
 // clear of the rolled margin, including the fine lower lashes.
 // The shortest upper lashes at the duct can be under 0.6 mm.
 // Clear the skin within the second segment, even at full closure.
 let fine=select(1.-smoothstep(116.,151.,x),1.-smoothstep(118.,155.,x),!hi);
 let exitLift=(.0033+.0031*fine)*smoothstep(.005,.026-.012*fine,distanceAlong)*(1.-smoothstep(.06,.218,distanceAlong));
 o.w=anchor+offset+N*(rise*smoothstep(.008,.051,distanceAlong)+exitLift-.0065);
 // Limit the shaft against a second sample of the moving skin.
 // As the tarsal plate rolls across the eye, the tangent of the
 // triangle containing the root alone cannot describe this curvature.
 if(distanceAlong>.004&&distanceAlong<.369){
   let frame=transpose(hf);
   let leaf=o.w;
   let deltaLocal=frame*(leaf-anchor);
   var uv=cell+vec2f(deltaLocal.x*64.,deltaLocal.y*81.);
   var separation=1.;
   for(var i=0;i<2;i++){
     uv=clamp(uv,vec2f(.01),vec2f(217.99,185.99));
     let k=skinSlot(origin+u32(uv.x)+pitch*u32(uv.y));
     let f=fract(uv);
     let one=f.x>f.y;
     let q=garment[k].xyz;
     let r=garment[k+pitch+1u].xyz;
     let v=garment[k+select(pitch,1u,one)].xyz;
     let sampleP=q*(1.-max(f.x,f.y))+r*min(f.x,f.y)+v*abs(f.x-f.y);
     let gap=frame*(leaf-sampleP);
     let u0=(frame*select(r-v,v-q,one)).xy;
     let v0=(frame*select(v-q,r-v,one)).xy;
     let offset=vec2f(gap.x*v0.y-gap.y*v0.x,u0.x*gap.y-u0.y*gap.x)/max(1.e-6,u0.x*v0.y-u0.y*v0.x);
     uv+=offset;
     separation=gap.z;
   }
   let visibility=smoothstep(.005,.026,distanceAlong)*(1.-smoothstep(.287,.369,distanceAlong));
   let clear=.0029+.009*smoothstep(.018,.137,distanceAlong);
   let deficit=clear-separation;
   o.w+=hf[2]*visibility*.5*(deficit+sqrt(deficit*deficit+.000018));
 }
 o.pos=scene.vp*vec4f(o.w,1.);
 o.n=normal;
 o.c=mix(vec3f(.087,.049,.033),vec3f(.189,.110,.068),.5+.5*sin(519.*a.tex.x));
 o.uv=vec3f(a.tex.xy,a.tex.w);o.mat=5;o.joint=2u;o.rest=a.p.xyz;o.clothWidth=a.tex.w;
 return o;
}
fn deform(a:Vertex,id:u32)->Out{
 if(a.p.w==5.&&abs(a.tex.w)>1.){return bristleSkin(a);}
 let suit=isGarment(id);
 if(!suit&&!facialSkin(a.p.w)){return animateVertex(a);}
 let slot=select(skinSlot(id),id-u32(scene.range.x),suit);
 let p=garment[slot];
 var o:Out;
 o.joint=u32(a.n.w);o.mat=i32(a.p.w);
 o.w=p.xyz;
 o.pos=scene.vp*vec4f(o.w,1.);
 let bone=scene.bones[o.joint]*(1.-a.tex.z)+scene.bones[u32(a.c.w)]*a.tex.z;
 var normal=a.n.xyz;
 if(o.joint==1u&&a.c.w==47.){normal=vec3f(normal.x,zipperSwing(normal.yz));}
 o.n=(bone*vec4f(normal,0.)).xyz;
 o.c=a.c.xyz;o.uv=vec3f(a.tex.xy,a.tex.w);o.rest=a.p.xyz;o.clothWidth=a.tex.w;
 if(suit&&o.mat>=16&&o.mat<=21){o.uv.z=p.w;}
 return o;
}
// Express the two deformed derivatives in an orthonormal frame of the
// unposed fabric. The across-grain derivative in particular can already
// be skewed before the leg moves. For F=[a b], U=sqrt(F^T F) has a
// closed 2 by 2 form. I-U is positive in a direction that got shorter.
// A rigid rotation or a bias cut by itself must yield zero strain.
fn cutStrain(ring:vec4u,du:vec3f,dv:vec3f)->vec3f{
 let u1=patternVertex(ring.x);let u0=patternVertex(ring.y);
 let v1=patternVertex(ring.z);let v0=patternVertex(ring.w);
 let x=cutPosition(u1.p.xyz,u32(u1.n.w))-cutPosition(u0.p.xyz,u32(u0.n.w));
 let y=cutPosition(v1.p.xyz,u32(v1.n.w))-cutPosition(v0.p.xyz,u32(v0.n.w));
 let yy=dot(y,y);
 if(yy<1e-9){return vec3f(0.);}
 let skew=dot(x,y)/yy;
 let width=x-y*skew;
 let ww=dot(width,width);
 if(ww<1.e-9){return vec3f(0.);}
 // For the probe preserve the true area ratio, before limiting the
 // two principal stretches for the detail normal. Keep a separate
 // validity weight so a degenerate pole never reads as compression.
 if(scene.stage.z==3.){
   return vec3f(length(cross(du,dv))*inverseSqrt(ww*yy),1.,0.);
 }
 let a=(du-skew*dv)*inverseSqrt(ww)*select(-1.,1.,u1.tex.x>=u0.tex.x);
 let b=dv*inverseSqrt(yy);
 let g=vec3f(dot(a,a),dot(b,b),dot(a,b));
 let area=length(cross(a,b));
 let U=(g+vec3f(area,area,0.))*inverseSqrt(max(1e-9,g.x+g.y+2.*area));
 return clamp(vec3f(1.,1.,0.)-U,vec3f(-.66),vec3f(.74));
}
// Only fully opaque triangles whose animation is already resolved
// enter the depth pass. Cut-out edges still evaluate their opacity.
@vertex fn preZ(@builtin(vertex_index) id:u32)->@invariant @builtin(position) vec4f{
 let index=select(skinSlot(id),id-u32(scene.range.x),isGarment(id));
 return scene.vp*vec4f(garment[index].xyz,1.);
}
@fragment fn depthMask()->SurfacePixel{
 return SurfacePixel(vec4f(0.),0u);
}
// The two garments and the exposed limbs are opaque, with positions
// solved before either draw. Avoid the much larger facial deformation
// program and its changing cut-outs on these indexed ranges.
@vertex fn suitVS(a:Vertex,@builtin(vertex_index) id:u32)->Out{
 let start=u32(scene.range.x);
 let p=garment[id-start];
 var o:Out;
 o.joint=u32(a.n.w);o.mat=i32(a.p.w);
 // A rigid nail and the pulp below it share the same distal bone.
 // Keep that bone in the pick pass for a moving close-up.
 o.anchor=select(o.joint,u32(a.c.w),a.tex.z>.5);
 o.w=p.xyz;
 o.pos=scene.vp*vec4f(o.w,1.);
 o.c=a.c.xyz;o.uv=vec3f(a.tex.xy,a.tex.w);o.rest=a.p.xyz;o.clothWidth=a.tex.w;
 if(o.mat>=16&&o.mat<=21){o.uv.z=p.w;}
 let ring=neighbors[id];
 if(any(ring!=vec4u(0))){
   let du=garment[ring.x-start].xyz-garment[ring.y-start].xyz;
   let dv=garment[ring.z-start].xyz-garment[ring.w-start].xyz;
   let gn=cross(du,dv);
   if(dot(gn,gn)>1e-16){
     o.n=normalize(gn);
     if(o.clothWidth!=0.&&o.mat>=16&&o.mat<=21&&o.mat!=19){
       o.gather=cutStrain(ring,du,dv);
     }
     return o;
   }
 }
 let bone=scene.bones[o.joint]*(1.-a.tex.z)+scene.bones[u32(a.c.w)]*a.tex.z;
 var normal=a.n.xyz;
 if(o.joint==1u&&a.c.w==47.){normal=vec3f(normal.x,zipperSwing(normal.yz));}
 o.n=(bone*vec4f(normal,0.)).xyz;
 return o;
}
// Integrate the opening between the two posed lip rims at each tooth.
// The view, the key and the studio fill see different solid angles.
// Sample under the enamel to soften occlusion over its short path.
fn oralExposure(o:Out)->vec3f{
 if(scene.pose.w<.295&&scene.facePose.x<.021){return vec3f(0.);}
 let H=scene.bones[2];
 let outward=normalize(H[2].xyz+H[0].xyz*(.382*o.rest.x));
 let origin=o.w-.091*outward;
 let key=normalize(scene.key.xyz);
 let ray=reflect(normalize(o.w-scene.eye.xyz),normalize(o.n));
 let top=skinSlot(u32(scene.lipBorder[3].w));
 let bottom=skinSlot(u32(scene.lipBorder[4].w));
 let end=u32(scene.lipBorder[5].w);
 var high=garment[top].xyz-origin;
 var low=garment[bottom].xyz-origin;
 var total=vec3f(0.);
 for(var i=4u;i<=end;i+=4u){
   let nextHigh=garment[top+i].xyz-origin;
   let nextLow=garment[bottom+i].xyz-origin;
   let along=.5*(nextHigh+nextLow-high-low);
   let rise=.5*(high+nextHigh-low-nextLow);
   let area=cross(along,rise);
   let towards=.25*(high+nextHigh+low+nextLow);
   // Two-point Gaussian quadrature across the height of each strip.
   for(var j=0u;j<2u;j++){
     let d=towards+select(-.2886751,.2886751,j==1u)*rise;
     let inv=inverseSqrt(.0036+dot(d,d));
     let r=d*inv;
     let solid=max(0.,dot(area,r))*inv*inv*max(.0,dot(r,outward));
     let k=sq(sq(max(0.,dot(r,key))));
     let g=sq(sq(max(0.,dot(r,ray))));
     total+=solid*vec3f(1.,k*k,g*g*g);
   }
   high=nextHigh;low=nextLow;
 }
 return min(vec3f(1.),total*vec3f(.159155,.795775,1.114085));
}
@vertex fn vs(a:Vertex,@builtin(vertex_index) id:u32)->Out{
 var o=deform(a,id);
 // A weight gradient changes the tangent plane. Rebuild it in world
 // space, on both sides of a wrapped seam, before interpolation.
 let ring=neighbors[id];
 if(any(ring!=vec4u(0))){
   let du=posed(ring.x)-posed(ring.y);
   let dv=posed(ring.z)-posed(ring.w);
   let gn=cross(du,dv);
   if(dot(gn,gn)>1e-16){
     // The stored neighbours are in triangle winding order.
     o.n=normalize(gn);
     if(isGarment(id)&&o.clothWidth!=0.&&o.mat>=16&&o.mat<=21&&o.mat!=19){
       o.gather=cutStrain(ring,du,dv);
     }
   }
 }
 if(o.mat==14 || (o.mat==15 && a.tex.w>=0.)){o.gather=oralExposure(o);}
 return o;
}
@vertex fn caster(a:Vertex,@builtin(vertex_index) id:u32)->@builtin(position) vec4f{return scene.lightVP*vec4f(deform(a,id).w,1.);}
// At portrait distance one lash tapers below a sample width. Draw
// the projection of the same round filament with continuous coverage.
// Ring zero and its two opposite neighbours recover the exact centre
// of each odd-sided ring. Travel along that centre after lid motion.
struct Filament {
 @builtin(position) pos:vec4f,
 @location(0) @interpolate(linear,centroid) span:vec2f,
 @location(1) pigment:vec3f,
 @location(2) tangent:vec3f,
 @location(3) emerging:f32,
 @location(4) bend:vec2f
}
fn filamentPoint(section:vec4u,j:u32)->vec4f{
 let id=section.x+j*(section.y+1u);
 let a=patternVertex(id);
 let b=patternVertex(id+section.y/2u).p.xyz;
 let c=patternVertex(id+section.y/2u+1u).p.xyz;
 let ratio=select(.552786405,.666666667,section.y==3u);
 let p=mix(a.p.xyz,.5*(b+c),ratio);
 let v=Vertex(vec4f(p,a.p.w),a.n,a.c,a.tex);
 return vec4f(deform(v,id).w,length(a.p.xyz-p));
}
// Each cornea is a convex mirror. Its reflection of an eyelash moves
// differently from either the visible hair or the light behind it.
// Project the posed fibre centrelines once, before the multisample pass.
// R is transmittance. GB hold the follicle contact and rim on the lid.
@group(0) @binding(44) var eyeDetail:texture_2d<f32>;
fn capAxis(side:f32)->vec3f{
 return normalize(vec3f(gazeAt(side)*vec2f(1.,-1.)/1.78,1.));
}
fn capCentre(side:f32)->vec3f{
 return vec3f(3.008*side,161.032,6.321)+capAxis(side)*(2.226/1.7222222);
}
fn halfMap(p:vec2f,side:f32)->vec2f{
 return vec2f(.5+.25*(side+p.x),.5-.5*p.y);
}
fn lidMap(x:f32,y:f32,side:f32)->vec2f{
 return halfMap(vec2f((x-187.)/113.,(581.-y)/100.),side);
}
struct LashRay{
 @builtin(position) pos:vec4f,
 @location(0) mask:vec4f,
 @location(1) @interpolate(flat) weight:f32
}
fn mapPos(uv:vec2f)->vec4f{
 return vec4f(uv.x*2.-1.,1.-2.*uv.y,0.,1.);
}
// At a specular point the two unit directions have equal and
// opposite components along both surface tangents. Solve these two
// constraints in the same paraboloid chart used by the camera.
// All positions are in iris radii, measured from the corneal apex.
fn rayNormal(pt:vec4f,M:mat3x3f,c:vec3f,vc:vec3f)->vec4f{
 let b=(M*(pt.xyz-scene.bones[2][3].xyz)-c)*1.7222222;
 let v=vc*1.7222222;
 let initial=normalize(v)+normalize(b+vec3f(0.,0.,1.));
 var q=initial.xy/max(1.,.8*initial.z);
 var width=.0;
 var coverage=.0;
 for(var j=0;j<5;j++){
    let p=vec3f(q,-.4*dot(q,q));
    let n=.8*q;
    let L=b-p;
    let E=v-p;
    let ie=inverseSqrt(max(.00001,dot(E,E)));
    let il=inverseSqrt(max(.00001,dot(L,L)));
    let lamp=L*il;
    let look=E*ie;
    let le=lamp.xy-lamp.z*n;
    let ve=look.xy-look.z*n;
    let bias=(lamp.z+look.z)*.8;
    let total=il+ie;
    let a=(1.+n*n)*total+bias-il*le*le-ie*ve*ve;
    let xy=n.x*n.y*total-il*le.x*le.y-ie*ve.x*ve.y;
    let det=a.x*a.y-xy*xy;
    let delta=le+ve;
    let shift=(a.yx*delta-xy*delta.yx)/max(.01,det);
    let visible=min(dot(E,vec3f(n,1.)),dot(L,vec3f(n,1.)));
    coverage=smoothstep(-.009,.127,visible)*(1.-smoothstep(.023,.15,length(delta)));
    width=pt.w*1.7222222*il*inverseSqrt(max(.0001,det));
    q+=clamp(shift,vec2f(-.287),vec2f(.287));
 }
 return vec4f(clamp(q*.824,vec2f(-.986),vec2f(.986)),min(width*.824,.015),coverage);
}
// Project the same filament towards the cornea along the key. The
// projected width includes the angular spread of the softbox.
fn lashToCap(pt:vec4f,M:mat3x3f,c:vec3f,L:vec3f)->vec4f{
 let b=(M*(pt.xyz-scene.bones[2][3].xyz)-c)*1.7222222;
 let dotL=L.z+.8*dot(b.xy,L.xy);
 let z=b.z+.4*dot(b.xy,b.xy);
 let disc=dotL*dotL-1.6*dot(L.xy,L.xy)*z;
 let dist=2.*z/max(.035,dotL+sqrt(max(.0,disc)));
 let uv=(b.xy-L.xy*dist)*.824;
 let inside=(1.-smoothstep(.847,.994,max(abs(uv.x),abs(uv.y))))*smoothstep(.01,.114,disc)*smoothstep(-.011,.078,dist);
 let gaussian=clamp(.044*dist,.0025,.081);
 return vec4f(clamp(uv,vec2f(-.982),vec2f(.982)),gaussian,inside);
}
@vertex fn lashMirrorVS(@location(0) section:vec4u,@builtin(vertex_index) i:u32)->LashRay{
 let root=patternVertex(section.x);
 let side=sign(root.tex.x);
 var out:LashRay;
 let along=f32(i%2u)*2.-1.;
 if(i<4u){
    let high=root.tex.w>0.;
    let s=vec2f(along,f32(i/2u)*2.-1.);
    let x=abs(root.tex.x)*62.;
    let a=lidArcs(x,side);let b=opening(x,side);
    let y=580.+62.*(161.-root.tex.y)+select(b.y-a.y,b.x-a.x,high);
    let uv=vec2f(x,y)+s*vec2f(2.36,2.886);
    out.pos=mapPos(lidMap(uv.x,uv.y,side));
    out.mask=vec4f(s,0.,0.);
    out.weight=select(-.88,-1.,high);
    return out;
 }
 let castStart=section.z+3u;
 let casting=i/2u>=castStart;
 let j=i/2u-select(2u,castStart,casting);

 let local=transpose(mat3x3f(scene.bones[2][0].xyz,scene.bones[2][1].xyz,scene.bones[2][2].xyz));
 let Z=capAxis(side);
 let X=normalize(cross(vec3f(0.,1.,0.),Z));
 let frame=transpose(mat3x3f(X,cross(Z,X),Z));
 let M=frame*local;
 let c=frame*capCentre(side);
 let vc=M*(scene.eye.xyz-scene.bones[2][3].xyz)-c;
 if(casting){
   let L=M*scene.key.xyz;
   let sample=filamentPoint(section,j);
   let p=lashToCap(sample,M,c,L);
   let p0=lashToCap(filamentPoint(section,max(j,1u)-1u),M,c,L);
   let p1=lashToCap(filamentPoint(section,min(j+1u,section.z)),M,c,L);
   let t=normalize(p1.xy-p0.xy+vec2f(.0000001));
   let radius=sample.w*1.7222222*.824;
   let sigma=sqrt(.39*radius*radius+p.z*p.z);
   let width=along*2.88*sigma;
   let uv=halfMap(p.xy+vec2f(-t.y,t.x)*width,side);
   out.pos=mapPos(uv);
   out.mask=vec4f(width,radius,sigma,p.w);
   out.weight=2.;
   return out;
 }
 let p=rayNormal(filamentPoint(section,j),M,c,vc);
 let p0=rayNormal(filamentPoint(section,max(j,1u)-1u),M,c,vc);
 let p1=rayNormal(filamentPoint(section,min(j+1u,section.z)),M,c,vc);
 let t=normalize(p1.xy-p0.xy+vec2f(.0000001));
 let sigma=.663+.19*p.z*512.;
 let end=along*(p.z*512.+sigma*1.25);
 let uv=halfMap(p.xy+vec2f(-t.y,t.x)*(end/512.),side);
 out.pos=mapPos(uv);
 out.mask=vec4f(end,p.z*512.,sigma,p.w);
 out.weight=1.;
 return out;
}
@fragment fn lashMirrorFS(o:LashRay)->@location(0) vec4f{
 let m=o.mask;
 if(o.weight<0.){
    let e=dot(m.xy,m.xy);
    let root=.317*exp(-15.25*e)+.086*exp(-4.76*e);
    let ring=exp(-sq((sqrt(e)-.31)/.123))*.362*(.628+.372*m.y);
    return vec4f(0.,root,ring,0.)*(-o.weight);
 }
 if(o.weight>1.5){
    let shadow=exp(-.5*sq(m.x/m.z))*min(1.,.78*m.y/m.z);
    return vec4f(0.,0.,0.,m.w*shadow);
 }
 let cover=clamp((m.y+.92*m.z-abs(m.x))/(1.84*m.z),0.,min(1.,m.y/(.92*m.z)));
 return vec4f(.931*m.w*cover,0.,0.,0.);
}
@vertex fn bristleVS(@location(0) section:vec4u,@builtin(vertex_index) i:u32)->Filament{
 let j=i/2u;
 let center=filamentPoint(section,j);
 let prev=filamentPoint(section,max(1u,j)-1u);
 let next=filamentPoint(section,min(j+1u,section.z));
 let T=normalize(next.xyz-prev.xyz+vec3f(1.e-8));
 let view=scene.eye.xyz-center.xyz;
 let axis=normalize(cross(T,view)+vec3f(1.e-8));
 let pixel=max(.00001,dot(view,scene.forward.xyz)/focusPixels());
 let s=f32(i%2u)*2.-1.;
 let w=2.*center.w/pixel;
 let extent=s*(.5*w+.863);
 let a=patternVertex(section.x);
 let lash=abs(a.tex.w)>1.;
 let pigment=mix(vec3f(.074,.047,.035),vec3f(.153,.089,.064),.5+.5*sin(a.tex.x*519.));
 var out:Filament;
 out.pos=scene.vp*vec4f(center.xyz+axis*(extent*pixel),1.);
 out.span=vec2f(extent,w);
 let warmFiber=pigment*vec3f(1.197,1.222,1.241);
 out.pigment=select(a.c.xyz*1.18,warmFiber*select(1.,1.547,a.tex.w<0.),lash);
 out.tangent=T;
 let root=select(.148,.341,a.tex.w>0.);
 let density=select(.784,.977,a.tex.w>0.);
 out.emerging=select(1.,mix(root,density,smoothstep(0.,2.59,f32(j))),lash);
 let H=normalize(normalize(view)+scene.key.xyz);
 out.bend=vec2f(dot(H,axis),dot(H,T));
 return out;
}
@fragment fn bristleFS(f:Filament)->@location(0) vec4f{
 let w=f.span.y;
 let r=abs(f.span.x);
 let aa=clamp(.55*w+.62-r,0.,min(w,.999));
 let coverage=mix(aa,aa*aa*(3.-2.*aa),smoothstep(.37,1.06,w)*.34);
 let mu=abs(dot(f.tangent,scene.key.xyz));
 let gloss=.0058*exp(-sq((mu-.153)/.283));
 let section=f.span.x/max(.9,w*.5);
 let lobe=exp(-sq((section-f.bend.x)/.261)-sq((f.bend.y-.041)/.29));
 let core=1.-.4*exp(-sq(section/.67));
 let silk=exp(-sq((f.bend.y+.197)/.322))*exp(-sq((section-f.bend.x*.827)/.68));
 let shadow=.562+.499*core;
 let color=f.pigment*f.pigment*(.547+.481*(1.-mu))*shadow+gloss+(.066*lobe+silk*vec3f(.018,.014,.011))*smoothstep(.61,2.93,w);
 return vec4f(finish(color*scene.fx.y,f.pos.xy).rgb,coverage*f.emerging);
}
fn hash(p:vec2f)->f32{
 var a=fract(vec3f(p.xyx)*vec3f(.1031,.103,.0973));
 a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);
}
fn noise(p:vec2f)->f32{
 let i=floor(p);let f=fract(p);let t=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2f(1,0)),t.x),mix(hash(i+vec2f(0,1)),hash(i+1.),t.x),t.y);
}
// Isotropic value noise in bind space. Micro-pigment must stay
// anchored when the arm turns through the key light.
fn dermis(p:vec3f)->f32{
 let i=floor(p.z);
 let f=fract(p.z);
 let offset=vec2f(7.,19.);
 return mix(noise(p.xy+i*offset),noise(p.xy+(i+1.)*offset),f*f*(3.-2.*f));
}
// Thin hair transmits light. The depth of the first fibre is different
// for every texel. The RGBA values store the transmission at four
// increasing distances *behind* it, in cm (Yuksel & Keyser 2008).
@group(0) @binding(16) var fibreStart:texture_depth_2d;
@group(0) @binding(17) var fibreLight:texture_2d<f32>;
const layerEnd=vec4f(.28,1.26,4.36,18.);
fn transmittance(uv:vec2f,z:f32)->f32{
 let uvSize=vec2f(textureDimensions(fibreStart));
 let pos=vec2i(uv*uvSize);
 let d=(z-textureLoad(fibreStart,pos,0))*350.-.031;
 if(d<=0.){return 1.;}
 let t=textureLoad(fibreLight,pos,0);
 let start=vec4f(0.,layerEnd.xyz);
 let u=clamp((d-start)/(layerEnd-start),vec4f(0.),vec4f(1.));
 return 1.-dot(vec4f(1.,t.xyz)-t,u);
}
fn transmission(q:vec3f,uv:vec2f)->f32{
 let texel=1./vec2f(textureDimensions(fibreLight));
 let nearest=textureLoad(fibreStart,vec2i(uv/texel),0);
 let delta=max(0.,(q.z-nearest)*350.);
 let radius=texel*min(4.26,.71+.18*delta);
 let a=radius*vec2f(.37,.93);
 let b=radius*vec2f(-.93,.37);
 let value=transmittance(uv,q.z)*2.+transmittance(uv+a,q.z)+transmittance(uv-a,q.z)+
   transmittance(uv+b,q.z)+transmittance(uv-b,q.z);
 return .032+.968*value/6.;
}
fn shadow(w:vec3f,N:vec3f)->f32{
 let q=(scene.lightVP*vec4f(w+N*.045,1.)).xyz;
 let uv=q.xy*vec2f(.5,-.5)+.5;
 if(any(abs(q.xy)>vec2f(.996))){return 1.;}
 var total=0.;
 for(var i=0;i<12;i++){
   let a=f32(i)*2.39996;
   let d=vec2f(cos(a),sin(a))*sqrt((f32(i)+.5)/12.);
   total+=textureSampleCompareLevel(depth,pcf,uv+d*.00375,q.z-.00076);
 }
 return (total/12.)*transmission(q,uv);
}
// The panel spans a finite solid angle. Find blockers in light space,
// then integrate a disc on the receiving plane. The window grows in
// centimetres with blocker separation, independently of camera zoom.
// Filaments keep their own opacity distribution along the light ray.
fn panelShadow(w:vec3f,N:vec3f,pixel:vec2f,ground:bool)->f32{
 let dim=vec2f(textureDimensions(depth));
 let texel=.5*abs(scene.key.w);
 let extent=texel*dim.x;
 let nl=dot(N,scene.key.xyz);
 let offset=.009+texel*(.42+1.08*(1.-max(0.,nl)));
 let q=(scene.lightVP*vec4f(w+N*offset,1.)).xyz;
 let uv=q.xy*vec2f(.5,-.5)+.5;
 // A macro crop can put the floor beyond the far face of the
 // light volume. Depth 1 is empty there, not an infinite blocker.
 let edgeCoord=max(abs(q.x),abs(q.y));
 if(edgeCoord>.996||q.z>=1.||q.z<=0.){return 1.;}
 let plane=(scene.lightVP*vec4f(N,0.)).xy*vec2f(.5,-.5)*extent;
 let slope=plane/max(.27,nl);
 let bias=.017+(.45+length(slope)*.742)*texel;
 let edge=clamp((1.-max(abs(q.x),abs(q.y)))*.5*extent,.03,10.);
 let range=min(edge,select(2.52,8.31,ground));
 var distance=0.;var weight=.02;
 for(var i=0;i<14;i++){
   let u=(f32(i)+.41)/14.;
   let theta=2.399963*f32(i);
   let delta=vec2f(cos(theta),sin(theta))*(.03+range*u*u);
   let loc=vec2i((uv+delta/extent)*dim);
   let blocker=textureLoad(depth,loc,0);
   let sampled=(vec2f(loc)+.5-uv*dim)*texel;
   let h=(q.z-blocker)*350.+dot(sampled,slope)-bias;
   let seen=smoothstep(.0,.41,h)*smoothstep(-.21,.41,.187*h-length(delta)+.316);
   distance+=seen*h;
   weight+=seen;
 }
 let penumbra=distance/weight;
 let size=select(.102,.114,ground);
 let radius=min(range,length(vec2f(.079+texel,penumbra*size)));
 let jitter=fract(52.982*(fract(dot(pixel,vec2f(.06711056,.00583715)))))-.5;
 let start=jitter*2.28;
 var total=0.;
 for(var i=0;i<22;i++){
   let theta=2.399963*f32(i)+start;
   let delta=vec2f(cos(theta),sin(theta))*(radius*sqrt((f32(i)+.5)/22.));
   let z=q.z+(dot(delta,slope)-bias)/350.;
   total+=textureSampleCompareLevel(depth,pcf,uv+delta/extent,z);
 }
 let lit=total/22.*transmission(q,uv);
 if(ground){
   // Feather only the floor receiver at the edge of local shadow coverage.
   let fade=max(smoothstep(.78,.995,edgeCoord),smoothstep(.919,1.,q.z));
   return mix(lit,1.,fade);
 }
 return lit;
}
fn finish(c:vec3f,p:vec2f)->vec4f{
 let a=max(c,vec3f(0.));
 let film=(a*(2.51*a+.03))/(a*(2.43*a+.59)+.14);
 return vec4f(pow(clamp(film,vec3f(0.),vec3f(1.)),vec3f(.4545))+(hash(p)-.5)*.009,1.);
}
// A soft, irregular pigment spot. Jitter lives in the cell with
// space for the whole falloff. Two skew grids break up the spacing.
fn fleck(q:vec2f,edge:f32,spread:f32)->f32{
 let id=floor(q);
 let r=hash(id+vec2f(117.,17.));
 let shift=vec2f(hash(id+18.3),hash(id-83.1))-.5;
 let offset=fract(q)-.5-shift*.54;
 let D=length(offset*vec2f(.913+.32*shift.y,1.14-.46*shift.x))*(1.+.31*edge);
 let size=(.046+.071*hash(id-3.1))*spread;
 let shape=1.-smoothstep(size*.24,min(.182,size*1.77),D);
 return shape*(.48+.68*hash(17.+id))*smoothstep(.46,.85,r);
}
fn skinMap(p:vec2f)->vec3f{return textureSampleLevel(face,samp,p/1254.,0.).rgb;}
// Preserve tanh's odd symmetry with a non-positive exponent. Lowering
// tanh(x) to (exp(2*x)-1)/(exp(2*x)+1) can turn a normal into NaN a
// few centimetres above the elbow, even when the wrinkle has faded.
fn foldSlope(x:f32)->f32{
 let a=exp(-min(2.*abs(x),18.));
 return sign(x)*(1.-a)/(1.+a);
}
fn sq(x:f32)->f32{return x*x;}
// Area lights are intersected in reflection space so the highlights follow
// both the view ray and the light rig. Softboxes use a dark internal baffle.
fn panelLight(R:vec3f,D:vec3f,extent:vec2f)->vec2f{
 let axis=normalize(D);let right=normalize(cross(axis,vec3f(0,1,0)));
 let up=cross(right,axis);
 let q=vec2f(dot(R,right),dot(R,up))/max(.001,dot(R,axis))/extent;
 let b=abs(q);let d=max(b.x,b.y);
 let bars=smoothstep(.018,.06,abs(q.x+.15))*(1.-.67*(1.-smoothstep(.019,.044,abs(q.y-.22))));
 let panel=(1.-smoothstep(.87,1.,d))*(.21+.79*bars)*step(0.,dot(R,axis));
 return vec2f(panel,exp(-.38*dot(q,q))*step(0.,dot(R,axis)));
}
// Rectangular sources in room space. Parallax across the body and the
// spread of each reflection come from surface position and roughness.
fn card(R:vec3f,w:vec3f,p:vec3f,r:vec2f,blur:f32,grain:vec3f)->f32{
 let delta=p-w;
 let d=normalize(delta);
 let u=normalize(cross(d,vec3f(0.,1.,0.)));
 let v=cross(u,d);
 let cosDir=dot(R,d);
 let st=vec2f(dot(R,u),dot(R,v))/max(.001,cosDir);
 // Integrate a separable long-tailed lobe between the card edges.
 // The projected half width grows with the slope variance.
 let a=r-st;
 let b=r+st;
 // Project the long axis of the reflection lobe onto both edges of
 // this particular source. A bias cut rotates the lobe with the cloth.
 let axis=vec2f(dot(grain,u),dot(grain,v));
 let sigma2=vec2f(blur*blur)+axis*axis;
 let edge=.5*(a*inverseSqrt(a*a+sigma2)+b*inverseSqrt(b*b+sigma2));
 return max(0.,edge.x*edge.y)*step(.001,cosDir);
}
// A finite area key plus a broad dyed layer under a clear polyurethane film.
fn lacquer(w:vec3f,N:vec3f,V:vec3f,L:vec3f,rough:f32,night:f32,occ:f32,body:vec3f,across:vec3f,machined:bool)->vec3f{
 let R=reflect(-V,N);
 let nv=clamp(dot(N,V),0.,1.);
 let nl=clamp(dot(N,L),0.,1.);
 let H=normalize(V+L);
 let nh=clamp(dot(N,H),0.,1.);
 let a2=sq(rough*rough+.041);
 let D=a2/(3.14159*sq(1.+(a2-1.)*nh*nh));
 let k=sq(rough+1.)*.125;
 let F=.046+.954*pow(1.-max(0.,dot(H,V)),5.);
 let ggx=.25*D*F*nl/max(.001,mix(nv,1.,k)*mix(nl,1.,k));
 let fres=.041+.46*pow(1.-nv,4.);
 let cool=mix(vec3f(.68,.868,1.),vec3f(.63,.837,1.082),night);
 let warm=mix(vec3f(1.,.852,.696),vec3f(1.21,.816,.571),night);
 let blur=rough*rough*1.14+.009;
 // First-order change in reflected direction under a rotation about
 // the yarn. Use the corresponding solid angle for body visibility.
 let cone=across*nv+N*dot(across,V);
 let width=sqrt(blur*blur+.5*dot(cone,cone));
 let contact=returnLight(w,N,R,width);
 let visibility=vec3f(.042+.958*contact.a);
 let localPos=w-vec3f(0.,96.,0.);
 let white=vec3f(1.,.96,.887);
 let key=card(R,localPos,L*264.,vec2f(.093,.294),blur,cone);
 let bounce=card(R,localPos,L*264.,vec2f(.117,.35),blur+.192,cone);
 let left=card(R,localPos,vec3f(-167.,65.,49.),vec2f(.044,.934),blur,cone);
 let right=card(R,localPos,vec3f(164.,54.,94.),vec2f(.019,.897),blur,cone);
 let rear=card(R,localPos,vec3f(123.,55.,-126.),vec2f(.058,.892),blur,cone);
 let roof=card(R,localPos,vec3f(-43.,147.,-67.),vec2f(.53,.11),blur,cone);
 let line=card(R,localPos,vec3f(-119.,33.,-99.),vec2f(.037,.93),blur,cone);
 var lights=white*(key*9.4+bounce*1.17)*occ+cool*(left*12.7+rear*10.2+roof*4.4)+warm*(right*8.7+line*12.1);
 // A low strip bounced off the cove reveals downward-facing forms.
 // Its long axis is horizontal. Preserve a dim ground reflection even
 // where the key light is occluded.
 let kicker=card(R,localPos,vec3f(-42.,-54.,-192.),vec2f(.85,.078),blur+.047,cone);
 let low=card(R,localPos,vec3f(74.,-41.,171.),vec2f(.59,.127),blur+.045,cone);
 lights+=cool*(kicker*1.11+low*.731)*(.57+.43*occ);
 lights+=mix(vec3f(.066,.09,.115),vec3f(.022,.083,.109),night);
 // Diffuse studio floor, downsampled to the angular spread of the coat.
 lights+=cool*(.29+.11*smoothstep(.3,.86,-R.y))*(1.-smoothstep(-.49,.03,R.y));
 let sideFill=vec3f(.27,.38,.45)*smoothstep(.11,.94,dot(R,normalize(vec3f(-.32,.76,-1.))));
 lights+=sideFill*(.61+.39*occ);
 // The bottom return of the cyclorama is a wide diffuse source.
 // Reflect its curved surface between the hanging cards and floor,
 // with a narrow falloff only at the base of each sweep.
 let lowAngle=exp(-sq((R.y+.573)/(.317+.71*blur)));
 let sideAngle=dot(R,normalize(vec3f(-.27,-.42,-.83)));
 let returnEdge=smoothstep(.34,.831,sideAngle);
 let downSweep=card(R,localPos,vec3f(-57.,-111.,-182.),vec2f(.832,.318),blur+.327,cone);
 let port=card(R,localPos,vec3f(68.,-79.,-138.),vec2f(.084,.47),blur+.213,cone);
 let drape=smoothstep(-.51,.67,dot(R,normalize(vec3f(1.,.05,-.411))));
 let wash=.205+.312*returnEdge+.189*drape;
 let room=mix(vec3f(.67,.832,.97),vec3f(.286,.483,.725),night);
 lights+=room*(.67+.33*occ)*(lowAngle*wash+downSweep*.607+port*1.167);
 // The aperture and negative fill break the broad cove reflection.
 let shutter=card(R,localPos,vec3f(-86.,46.,-192.),vec2f(.19,.39),blur,cone);
 let cut=card(R,localPos,vec3f(14.,31.,182.),vec2f(.091,.37),blur,cone);
 let side=card(R,localPos,vec3f(193.,21.,-.31),vec2f(.011,.52),blur,cone);
 let floorStrip=card(R,localPos,vec3f(-28.,-41.,-131.),vec2f(.57,.019),blur,cone);
 lights*=1.-.77*shutter-.56*cut;
 lights+=side*white*12.5+floorStrip*cool*3.89;
 // Wraparound sail above the strip light and a graduated reflector
 // on the far side of the set. A neutral grey diffuser preserves the
 // pearlescent base colour between hard sources as the model rotates.
 let box=card(R,localPos,L*216.+vec3f(-18.,24.,17.),vec2f(.332,.806),blur+.239,cone);
 let divider=card(R,localPos,L*216.+vec3f(0.,3.,11.),vec2f(.08,.842),blur+.163,cone);
 let screen=card(R,localPos,vec3f(-28.,54.,-155.),vec2f(.361,.944),blur+.224,cone);
 let tape=card(R,localPos,vec3f(-19.,65.,-152.),vec2f(.038,.884),blur+.031,cone);
 let trim=card(R,localPos,vec3f(172.,79.,-1.),vec2f(.25,.92),blur+.251,cone);
 let silk=card(R,localPos,vec3f(-174.,42.,13.),vec2f(.302,.897),blur+.239,cone);
 lights+=white*(box*1.46-.62*divider)*(.54+.46*occ);
 lights+=cool*(1.196*screen+4.61*tape+1.174*trim)+mix(warm,white,.43)*silk*1.36;
 lights+=mix(vec3f(.018,.037,.055),vec3f(.004,.03,.058),night)*2.56;
 let depthTint=pow(clamp(dot(N,H),0.,1.),35.);
 let east=max(0.,dot(N,normalize(vec3f(.839,.191,.762))));
 let dyed=body*(.142+.774*occ*nl+.923*depthTint*occ+.13*max(0.,N.y)+night*(.058+.253*east));
 let broad=pow(max(0.,dot(N,H)),13.);
 let sharp=pow(max(0.,dot(N,H)),72.);
 let lacquerBloom=(vec3f(.006,.056,.079)*broad+white*(.105*sharp+.81*ggx))*occ;
 if(night>0.){
   // Daylight coming through the hangar opening. The bright bay
   // crosses the chest and heels as one tall reflection. Keep the
   // broad return low enough that the dark stretch panels stay dark.
   let door=card(R,localPos,vec3f(95.,38.,191.),vec2f(.239,.917),blur+.142,cone);
   let frame=card(R,localPos,vec3f(82.,38.,197.),vec2f(.022,.883),blur+.054,cone);
   let bay=vec3f(.904,.973,1.067)*max(0.,1.56*door-.71*frame);
   lights+=night*(throughGlass(w,R,clamp(blur*15.,1.67,4.6))*1.12+bay*mix(.51,1.,occ));
 }
 // Broad incident light from the studio and deck. Resolve it separately
 // from the narrow sources intercepted by the nearby body.
 let horizon=exp(-sq((R.y+.26)/.556));
 let faceUp=max(.0,N.y+.43);
 let floorTone=mix(vec3f(.0058,.0091,.0131),vec3f(.002,.007,.014),night)*(.15+faceUp+.51*horizon)
    +mix(vec3f(.012,.017,.025),vec3f(.003,.009,.014),night)*smoothstep(.08,.76,-N.y);
 if(machined){
   // Bare metal reflects the set in its own colour. Only a grazing
   // reflection loses its tint. Preserve the dark return off the suit.
   let f0=clamp(.062+.934*body,vec3f(.0),vec3f(.986));
   let metal=mix(f0,white,pow(1.-nv,5.));
   let source=(.232*lights+.103*white*occ)*visibility;
   let glint=(.848*ggx+.072*sharp)*occ*white;
   return metal*(source+glint+.541*contact.rgb)+floorTone;
 }
 let pigment=mix(white,normalize(body+.0001),.82*smoothstep(.08,.218,body.g-body.r+.111));
 let diffuseMask=mix(vec3f(1.),visibility,.41);
 let coating=mix(white,pigment*1.48,.48);
 let coat=lights*(.855*fres)*coating*mix(visibility,diffuseMask,.124)+(lacquerBloom+floorTone)*diffuseMask;
 let incoming=contact.rgb*mix(coating,white,.778)*(.064+1.021*fres);
 return dyed+coat+incoming;
}
// Pigmented stroma. Angles are in turns. Wrap the lattice indices so the
// fibers, their gradients and the pits meet continuously at the meridian.
fn irisField(a:f32,n:f32,y:f32)->vec3f{
 let uv=vec2f(a*n,y);
 let i=floor(uv);
 let f=fract(uv);
 let t=f*f*(3.-2.*f);
 let dx=6.*f*(1.-f);
 let xs=i.x+vec2f(0.,1.);
 let ix=xs-n*floor(xs/n);
 let b0=vec2f(hash(vec2f(ix.x,i.y)),hash(vec2f(ix.y,i.y)));
 let b1=vec2f(hash(vec2f(ix.x,i.y+1.)),hash(vec2f(ix.y,i.y+1.)));
 let k=mix(b0,b1,t.y);
 return vec3f(mix(k.x,k.y,t.x),dx.x*(k.y-k.x),dx.y*mix(b1.x-b0.x,b1.y-b0.y,t.x));
}
// A crypt opens between neighboring bundles. Its center, tilt and footprint
// vary independently. The lateral offset diverts the surface fibers to either
// edge, while the tissue on the recessed plane remains visible through it.
fn irisCrypt(a:f32,n:f32,height:f32,salt:f32,scatter:f32)->vec3f{
 let x=a*n;
 let index=floor(x);
 var field=vec3f(0.);
 for(var j=-1;j<=1;j++){
   let i=index+f32(j);
   let key=vec2f(i-n*floor(i/n),salt);
   let center=.17+.66*hash(key);
   let v=height+scatter*(hash(key+1.9)-.5);
   let w=.135+.247*hash(key+7.6);
   let h=.057+.076*hash(key+4.2);
   let bend=(hash(key+27.1)-.5)*v*3.6;
   let d=vec2f((x-i-center+bend)/w,v/h);
   let density=.065+.879*hash(key+11.3);
   field+=vec3f(1.,d)*density*exp(-dot(d,d));
 }
 return field;
}
// Lighting side only. Use a smooth corneal paraboloid in iris radii,
// z = .642 - .4 |c|^2 (Chiang and Burley 2018). Follow a ray from the
// extended key through c onto the pigment, solving for c at this fragment.
// The Jacobian of that map gives the local concentration of the key.
fn irisKey(p:vec2f,light:vec3f,relief:f32)->vec4f{
 let eta=1./1.336;
 let k=1.-eta*eta;
 let z=.642-relief;
 let L=normalize(vec3f(light.xy,max(.205,light.z)));
 var c=p+L.xy*((z-.4*dot(p,p))*(1.25-.38*L.z));
 var ray=L;
 var irradiance=0.;
 // Take extra Newton steps for light grazing the cornea. The
 // bounded steps and source gain matter most at grazing incidence.
 let steps=select(select(4,5,L.z<.55),8,L.z<.375);
 for(var j=0;j<steps;j++){
   let n=.8*c;
   let f=L.z+dot(n,L.xy);
   let root=sqrt(k*(1.+dot(n,n))+eta*eta*f*f);
   let b=k/(root+eta*f);
   ray=eta*L+b*vec3f(n,1.);
   let s=ray.xy/ray.z;
   let h=z-.4*dot(c,c);
   let scale=.8*h*b/ray.z;
   let t=scale*(n-s)/root;
   let j0=vec2f(1.-scale,0.)+s*n.x+t*ray.x;
   let j1=vec2f(0.,1.-scale)+s*n.y+t*ray.y;
   let area=j0.x*j1.y-j0.y*j1.x;
   let residual=p+h*s-c;
   // Near a fold of the caustic there may be no incident path.
   // Fade the contribution over the footprint of the panel rather
   // than assigning the brightness of its last trial ray.
   let miss=dot(residual,residual);
   irradiance=max(0.,f)/max(.104,area)*(1.-smoothstep(.0000000625,.000004,miss));
   if(miss<1.e-11){break;}
   let stepXY=(vec2f(j1.y,-j0.y)*residual.x+vec2f(-j1.x,j0.x)*residual.y)/max(.047,area);
   c+=clamp(stepXY,vec2f(-.34),vec2f(.34));
 }
 // The outer shading already applies incident light to the convex ball.
 // Compensate that cosine on the iris while retaining its ambient light.
 let nl=max(0.,dot(light,normalize(vec3f(.82*p,1.))));
 let direct=.646+.667*nl;
 let power=.505+.65*min(1.67,irradiance);
 let opacity=smoothstep(-.16,.29,light.z);
 let gain=mix(1.,clamp(power/direct,.67,1.927),.91*opacity);
 return vec4f(ray,gain);
}
// The annulus is parametrised by turn and distance from the moving
// pupil. Both eyes have their own continuous polar chart. R and G are
// two independent elevations measured in iris radii. B is the optical
// density of the fine bridging fibres. A stores the open-sky fraction.
// Pigment is generated alongside the geometry, before any lighting.
@group(0) @binding(45) var stroma:texture_2d_array<f32>;
@group(0) @binding(46) var pigmentField:texture_2d_array<f32>;
@group(0) @binding(47) var newStroma:texture_storage_2d_array<rgba16float,write>;
@group(0) @binding(48) var newPigment:texture_storage_2d_array<rgba8unorm,write>;
@compute @workgroup_size(8,8)
fn growIris(@builtin(global_invocation_id) gid:vec3u){
 let size=textureDimensions(newStroma);
 if(any(gid.xy>=size)){return;}
 let chart=(vec2f(gid.xy)+.5)/vec2f(size);
 let side=select(-1.,1.,gid.z==1u);
 let a=chart.x;
 let v=chart.y*1.2-.11;
 let az=(a-.165*side)*6.2831853;
 let d=vec2f(cos(az),sin(az));
 let r=.36+.64*v;
 let seed=vec2f(8.34,-5.17)*side;
 let sector=noise(d*4.48+seed);
 let fan=noise(d*11.2+seed*.61);
 let braid=irisField(a,81.,32.+side).x;
 let front=.306+.159*(sector-.5)+.207*(fan-.5)+.105*(braid-.5);
 let turn=irisField(a,28.,3.14*v+4.*side+5.3);
 let weave=irisField(a+.003*turn.x,93.,8.9*v+7.1*side);
 let bend=.0101*(turn.x-.5)+.00285*(weave.x-.5);
 let flow=a+bend*(.21+sin(3.141593*v));
 let meander=irisField(flow,170.,11.1*v+12.93*side).x-.5;
 let collar=front+.072*(weave.x-.5)+.031*meander;
 let lip=v-collar;
 let p0=irisCrypt(flow,39.,v-.39-.47*(collar-.31),12.45*side,.262);
 let p1=irisCrypt(flow+.001,74.,(v-.62-.18*(collar-.31))*1.29,27.86*side,.658);
 let p2=irisCrypt(flow+.026,23.,(v-.512-.31*(collar-.31))*.818,44.2*side,.313);
 let crypt=p0+.74*p1+.826*p2;
 let pore=crypt.x+.124*meander+.095*(weave.x-.5);
 let hollow=smoothstep(.104,.59,pore)*smoothstep(.043,.192,v);
 let banks=exp(-sq((pore-.209)/.102))*smoothstep(.037,.159,crypt.x);
 let fiberAz=flow-.0071*p0.y-.0032*p1.y-.012*p2.y+.002*meander;
 let gather=irisField(fiberAz,105.,5.24*v+29.57*side);
 let split=irisField(fiberAz+.0026*(gather.x-.5),199.,9.64*v+32.59*side);
 let stem=fiberAz+.00173*(gather.x-.5)+.00138*(split.x-.5);
 let wire=irisField(stem,408.,13.42*v+16.19*side);
 let filament=irisField(stem+.00085*(wire.x-.5),865.,16.25*v+22.37*side);
 let broad=gather.x-.5;
 let branch=split.x-.5;
 let vein=wire.x-.5;
 let hair=filament.x-.5;
 let bundleTone=.29*(turn.x-.5)+.47*broad+.49*branch+.49*vein+.42*hair;
 let bridge=exp(-sq((wire.x-.635+.24*branch)/.147));
 let strands=clamp(.861+1.177*bundleTone+.311*bridge,.237,2.07);
 let gold=mix(vec3f(.077,.057,.039),vec3f(.186,.117,.051),.13+.57*fan+.27*turn.x);
 let jade=mix(vec3f(.043,.099,.111),vec3f(.099,.137,.076),sector);
 let blend=smoothstep(-.163,.247,lip+.116*broad+.119*branch+.096*vein+.184*(turn.x-.5));
 var color=mix(gold,jade,blend)*strands;
 // Broken trabeculae expose a darker, separately patterned bed.
 let deep=irisField(a+.35*bend,127.,5.84*v+14.*side).x;
 let mesh=irisField(a+.0027*deep,352.,9.8*v+4.6*side).x;
 let dark=mix(vec3f(.062,.04,.024),vec3f(.032,.058,.068),blend);
 let floorColor=dark*(1.+.91*(deep-.5)+1.08*(mesh-.5));
 color=mix(color,floorColor,hollow);
 let honey=exp(-sq((lip+.049*crypt.z)/(.025+.033*weave.x)));
 let mantle=vec3f(.184,.097,.017)*honey*(.062+1.355*turn.x*turn.x)*(1.-.805*hollow);
 let edgeHue=mix(vec3f(.118,.086,.048),vec3f(.066,.089,.088),blend);
 color+=(mantle+banks*edgeHue*.68)*(.26+.81*strands);
 let veilAz=mix(fiberAz,flow,.68)+.00185*meander+.0051*(weave.x-.5);
 let veil=irisField(veilAz,256.,13.5*v+18.1*side);
 let silk=irisField(veilAz+.0011*(veil.x-.5),581.,17.2*v-15.6*side);
 let lace0=exp(-sq((veil.x-.58+.056*broad)/.113));
 let lace1=smoothstep(.522,.876,silk.x+.21*branch);
 let lace=(.32*lace0+.49*lace1)*(.32+.691*weave.x+.32*hollow);
 let strandUV=fiberAz+.00129*branch-.00157*meander+.00049*hair;
 let wisps=irisField(strandUV,504.,24.37*v-7.39*side);
 let cord=exp(-sq((wisps.x-.548+.146*vein)/(.092+.061*turn.x)));
 let scatter=cord*(.24+.86*weave.x+.57*banks);
 color+=mix(vec3f(.089,.074,.047),vec3f(.091,.129,.125),blend)*scatter*.74;
 let spot=d*r;
 let grain=noise(spot*138.+seed);
 let dust=noise(spot*236.-seed*.563);
 let fleck=noise(spot*29.5+seed*.92+.57*meander+.45*vec2f(-d.y,d.x)*branch);
 let rust=smoothstep(.768,.981,fleck+.141*branch+.204*(grain-.5));
 let stain=rust*smoothstep(.18,.69,.44*sector+.56*weave.x);
 color=mix(color,color*vec3f(.89,.492,.208),stain*.84);
 color+=vec3f(.174,.077,.013)*honey*stain;
 color*=1.+.35*(grain-.5)+.36*(dust-.5);
 let arc=irisField(a,12.,6.3*v+25.1*side);
 let arch=v+.101*(sector-.5)+.033*(turn.x-.5)+.013*(weave.x-.5)+.0047*broad;
 let phase=fract(7.32*arch+3.9*sq(arch-.483)+.18*arc.x)-.5;
 let dist=phase/(.097+.067*fan);
 let fold=smoothstep(.41,.701,v)*smoothstep(.271,.789,arc.x+.21*(fan-.5));
 let valley=exp(-sq(dist));
 let facingEdge=exp(-sq(dist+1.37))+exp(-sq(dist-1.37));
 color*=1.+fold*(.072*facingEdge-.294*valley);
 let edge=smoothstep(.737,1.05,r+.075*broad+.033*(fan-.5));
 color=mix(color,vec3f(.009,.014,.016)*(.76+.48*turn.x),edge);
 let fringe=.011*broad+.0084*(braid-.5)+.0067*branch+.0056*vein;
 let band=r-.36-fringe;
 let ruff=exp(-sq((band-.016-.011*broad)/(.011+.008*fan)));
 let returnEdge=exp(-sq((band-.029-.009*branch)/(.006+.004*fan)));
 color*=(1.-ruff*(.671+.27*branch))*(.529+.471*smoothstep(.011,.194,v));
 color+=vec3f(.038,.021,.012)*returnEdge*(.29+.57*strands);
 // A low canopy of pigment-bearing bundles. The strongest radial
 // pleats stop at the irregular crest. Holes expose the deeper mesh.
 let fluting=irisField(a+.0037*meander+.002*broad,83.,3.65*v+3.98*side).x;
 let slit=(1.-smoothstep(.052,.457,fluting+.122*branch))*smoothstep(.009,.086,v)*(1.-smoothstep(-.18,.067,lip));
 let vault=.016+.031*exp(-sq((v-front)/.267))+.012*exp(-sq((v-.07)/.168));
 let ridge=.024*exp(-sq((lip+.031*crypt.z)/(.036+.037*weave.x)));
 let bundle=.024*broad+.0136*branch+.0053*vein+.002*hair;
 let rim=.023*ruff-.014*(1.-smoothstep(.0,.014,band));
 let wrinkles=fold*(.0048*facingEdge-.013*valley);
 let group=(.011*(turn.x-.5)+bundle+.0017*scatter+.0032*bridge-.026*slit);
 let upper=vault+rim+ridge+.014*banks+group+wrinkles;
 let floorZ=-.015+.009*(deep-.5)+.004*(mesh-.5)+.007*turn.x;
 // Finer filaments fork on the high points of a bundle, then
 // follow the banks of the crypt. Give the lower bed its own grain
 // so a fibre crossing an opening moves independently of its floor.
 let micro=f32(size.x)/8192.;
 let fork=stem+.00068*vein+.00034*hair+.00019*(grain-.5);
 let fibre=irisField(fork,1471.,31.7*v-52.74*side).x-.5;
 let barb=irisField(fork+.000236*fibre,2577.,54.4*v+33.85*side).x-.5;
 let trace=a+.00315*deep+.00071*mesh;
 let loose=irisField(trace,1147.,47.3*v+1.7*side).x-.5;
 let braid2=irisField(trace+.00092*loose+.00025*meander,668.,21.51*v-12.28*side).x;
 let shore=smoothstep(.039,.471,hollow)*(1.-smoothstep(.721,1.,hollow));
 let burr2=clamp((.77+.33*meander)*exp(-sq((braid2-.622+.093*grain)/.081))+.43*loose,0.,1.);
 let grain2=noise(spot*518.+seed*.329)-.5;
 let twine=mix(fibre+micro*.76*barb,loose,hollow);
 let slope=clamp(fold*.12+.91-.36*hollow,.37,1.);
 let burr=smoothstep(.163,.474,fibre-.31*vein+.34*barb)*(.174+.7*dust+.21*branch);
 let woven=slope*(.00113*twine+.00044*grain2+.00068*burr);
 let inside=hollow*(.00296*(braid2-.5)+.0019*(burr2-.17));
 let pit=mix(upper,floorZ,hollow)+woven+inside+.0047*shore*twine;
 let stipple=smoothstep(.57,.823,dust+.413*grain2+.139*meander);
 let flecks=mix(vec3f(.088,.066,.028),vec3f(.065,.095,.083),blend);
 color*=max(.32,1.+.481*twine+.28*grain2-.134*stipple);
 color+=flecks*burr*(.59+.217*turn.x)*(1.-.85*hollow);
 color+=flecks*(.471+.36*mesh)*burr2*hollow;
 // Tiny gaps and broken runs keep the crests scalloped. The
 // disturbance stays in chart space during dilation and eye motion.
 let lacuna=smoothstep(.57,.819,.397*grain+.603*dust+.23*grain2);
 let debris=smoothstep(.621,.927,.51*grain+.492*dust+.184*barb+.217*stain);
 color*=1.-lacuna*(.218+.21*shore);
 color+=flecks*debris*1.15*(1.-edge);
 let spanArc=irisField(a+.00185*meander+.0092*(turn.x-.5),143.,7.64*v+41.5*side);
 let fine=irisField(a+.00475*spanArc.x+.00052*branch+.0072*(weave.x-.5),298.,11.1*v+1.36*side);
 let cover0=exp(-sq((spanArc.x-.614)/.051))*(.271+.73*fine.x);
 let cover1=exp(-sq((fine.x-.51)/.068))*smoothstep(.083,.6,spanArc.x);
 let web=clamp(.75*cover0+.57*cover1,.0,.888);
 let veilFiber=irisField(veilAz+.00113*(veil.x-.5)+.00039*(silk.x-.5),1693.,29.32*v+21.45*side).x;
 let warp=irisField(a+.00476*spanArc.x+.00053*branch+.0072*(weave.x-.5),1173.,28.3*v-11.8*side).x;
 let branch2=irisField(flow+.00136*turn.x+.0018*meander,1323.,17.9*v+18.12*side).x;
 let pair=exp(-sq((branch2-.671)/.105))*(.094+.121*warp)*smoothstep(.36,.753,silk.x);
 let net=smoothstep(.707,.906,warp)*(.068+.27*web+.133*hollow)*(.32+.68*fine.x)+pair*hollow;
 let canopy=max(pit+.0018,vault+.006+.012*honey+.009*(veil.x-.5)+.004*branch-.009*hollow);
 let cover=smoothstep(.032,.187,v)*(1.-smoothstep(.725,.967,v))*clamp((.639*lace+web*max(.162,hollow))*(.41+1.095*veilFiber)+net,.0,.921);
 let open=clamp(1.-.284*hollow-.19*slit-.13*fold*valley+.096*broad,.358,1.1);
 let alpha=smoothstep(-.0027,.0031,band);
 color*=1.-.153*slit;
 let elevation=mix(-.058,pit,alpha);
 let tissue=vec4f(elevation,canopy,cover,open);
 textureStore(newStroma,vec2i(gid.xy),i32(gid.z),tissue);
 textureStore(newPigment,vec2i(gid.xy),i32(gid.z),vec4f(color*1.68,alpha));
}
// A height footprint rather than a contrast threshold filters
// the same geometry down to a few pixels in portrait views.
@compute @workgroup_size(8,8)
fn filterIris(@builtin(global_invocation_id) gid:vec3u){
 let size=textureDimensions(newStroma);
 if(any(gid.xy>=size)){return;}
 var s=vec4f(0.);
 var p=vec4f(0.);
 for(var i=0u;i<4u;i++){
    let q=vec2i(gid.xy*2u+vec2u(i%2u,i/2u));
    s+=textureLoad(stroma,q,i32(gid.z),0);
    p+=textureLoad(pigmentField,q,i32(gid.z),0);
 }
 textureStore(newStroma,vec2i(gid.xy),i32(gid.z),s*.25);
 textureStore(newPigment,vec2i(gid.xy),i32(gid.z),p*.25);
}
struct IrisChart {
 pupil:f32,
 span:f32,
 side:f32,
 layer:i32,
 zoom:f32,
 height:f32
}
fn irisSample(p:vec2f,c:IrisChart)->vec2f{
 let u=(length(p)-c.pupil)/c.span;
 return vec2f(atan2(p.y,p.x)*.159154943+.165*c.side,(u+.11)/1.2);
}
fn irisZ(p:vec2f,c:IrisChart)->vec4f{
 let v=textureSampleLevel(stroma,skylineSampler,irisSample(p,c),c.layer,c.zoom);
 return vec4f(v.xy*c.height,v.zw);
}
// The refracted ray is anchored on the pigment plane. Walk down from
// the front of the iris until it hits the sparse web and the opaque
// part of the stroma. A fibre can span a pit without filling it in.
fn irisIntersection(p:vec2f,slant:vec2f,c:IrisChart,steps:i32)->vec2f{
 let upper=.117*c.height;
 let interval=.177*c.height/f32(steps);
 var low=vec2f(-.06*c.height);
 var done=vec2(false);
 for(var i=0;i<=steps;i++){
   let z=upper-interval*f32(i);
   let delta=irisZ(p-slant*z,c).xy-z;
   let cross0=delta.x>=0.&&!done.x;
   let cross1=delta.y>=0.&&!done.y;
   low=select(low,vec2f(z),vec2(cross0,cross1));
   done=vec2(done.x||cross0,done.y||cross1);
   if(all(done)){break;}
 }
 var high=low+interval;
 for(var j=0;j<4;j++){
   let z=.5*(low+high);
   let h=vec2f(irisZ(p-slant*z.x,c).x,irisZ(p-slant*z.y,c).y);
   high=select(high,z,h<z);
   low=select(z,low,h<z);
 }
 return .5*(low+high);
}
// Directional visibility along the light ray inside the fluid. Occluders
// are tested in centimetre ratios, independent of zoom. Neighbouring
// ridges block the key, but admit the soft return from the room.
fn irisVisibility(p:vec2f,h:f32,L:vec3f,c:IrisChart,bias:f32,count:i32)->vec2f{
 var occlusion=vec2f(0.);
 let start=bias*1.39;
 let f=max(.27,length(L.xy));
 let width=.195+.104*(1.-max(0.,L.z));
 for(var i=0;i<count;i++){
   let u=f32(i)/f32(count);
   let t=start+.163*u*(.183+.817*u);
   let test=p+L.xy*t;
   if(h+L.z*t>.117*c.height){break;}
   let level=irisZ(test,c);
   let clearance=(level.xy-h-(L.z*t+.00096+bias*.19))/max(.0013,t*f);
   let shadow=smoothstep(vec2f(-width),vec2f(width),clearance);
   occlusion=max(occlusion,shadow*vec2f(1.,level.z));
 }
 return 1.-occlusion;
}
// Follow the ray back to its entry point. A lid can obscure the
// incoming light over a part of the iris which the viewer still sees.
// As the pupil changes or a lash moves, this footprint moves with it.
// A tight pair of shadow maps sees the exposed globe through the
// actual opening of each eyelid. Work in light space, independently
// of the camera, so the light that reaches a pit under the upper lid
// can come from a different direction than the ray that reveals it.
@group(0) @binding(49) var orbitalDepth:texture_depth_2d;
fn lidRayCoords(w:vec3f,side:f32)->vec3f{
 let center=(scene.bones[2]*vec4f(capCentre(side),1.)).xyz;
 let l=scene.key.xyz;
 let x=normalize(vec3f(l.z,0.,-l.x));
 let y=cross(l,x);
 let d=w-center;
 // 2.2 cm wide at the eye, 14 cm of clearance towards the lamp.
 return vec3f(dot(d,x)/1.1,dot(d,y)/1.1,.7-dot(d,l)*.05);
}
struct SocketProjection{
 @builtin(position) pos:vec4f,
 @location(0) chart:vec2f
}
@vertex fn lidProject(a:Vertex,@builtin(vertex_index) id:u32,@builtin(instance_index) i:u32)->SocketProjection{
 let w=garment[skinSlot(id)].xyz;
 let side=f32(i)*2.-1.;
 var o:SocketProjection;
 o.pos=vec4f(lidRayCoords(w,side),1.);
 o.chart=a.tex.xy*1254.;
 return o;
}
@fragment fn lidSilhouette(o:SocketProjection){
 let x=abs(o.chart.x-639.);
 let edges=opening(x,o.chart.x-639.);
 if(x>92.&&x<280.&&o.chart.y>edges.x+.13&&o.chart.y<edges.y-.08){discard;}
}
fn socketLight(pt:vec3f,side:f32,path:f32)->f32{
 // The wet surface, already displaced by the gaze, rides up slightly
 // with the lower plate. Reverse the smile lift to find its neutral
 // coordinate. The caustic must stay attached during a squint.
 let joy=max(.0,scene.pose.w);
 let press=.118*scene.facePose.y+.076*joy;
 let ax=abs(pt.x);
 let a=sq((ax-3.18)/1.245);
 let n=sq((ax-3.132)/1.16);
 let lift=press*exp(-a-sq((pt.y-160.411)/.588))-.032*joy*exp(-n-sq((pt.y-161.564)/.884));
 let y=pt.y-lift;
 let zz=.124*press*exp(-a-sq((y-160.411)/.588));
 let h=ax*62.;
 let sep=580.+(161.-y)*62.-opening(h,side).y;
 let local=(.686*joy+.314*scene.facePose.y)*smoothstep(101.,148.,h)*(1.-smoothstep(241.,286.,h));
 let relief=(.049*exp(-sq((sep-13.)/9.76))-.019*exp(-sq((sep-26.)/6.15)))*local;
 let world=scene.bones[2]*vec4f(pt.xy,pt.z+zz+relief,1.);
 let q=lidRayCoords(world.xyz,side);
 let offset=vec2f(.5+.25*side,.5);
 let uv=offset+vec2f(.25,-.5)*q.xy;
 let bound=vec2f(.249,.498);
 // Integrate the finite angular width of the key. The footprint grows
 // with the actual distance travelled inside the eye. PCF is applied
 // in light space, where the mesh and the optical entry point agree.
 let span=(.0084+.079*path)/2.2;
 var lit=textureSampleCompareLevel(orbitalDepth,pcf,uv,q.z-.00031)*1.57;
 let radial=vec2f(.5,1.)*span;
 var tap=vec2f(.0,1.);
 for(var i=0;i<16;i++){
   let d=tap*sqrt((f32(i)+.5)/16.);
   tap=mat2x2f(-.7373689,.6754903,-.6754903,-.7373689)*tap;
   let mid=clamp(uv+d*radial,offset-bound,offset+bound);
   lit+=textureSampleCompareLevel(orbitalDepth,pcf,mid,q.z-.00031);
 }
 return lit/17.57;
}
fn irisAperture(p:vec2f,h:f32,k:vec3f,side:f32)->f32{
 let axis=capAxis(side);
 let X=normalize(cross(vec3f(0.,1.,0.),axis));
 let Y=cross(axis,X);
 let depth=.642-.4*dot(p,p)-h;
 let b=k.z+.8*dot(k.xy,p);
 let lengthIn=max(.0,2.*depth/(max(.09,b+sqrt(max(.0,b*b+1.6*dot(k.xy,k.xy)*depth)))));
 let q=p+lengthIn*k.xy;
 let pt=capCentre(side)+(q.x*X-q.y*Y-.4*dot(q,q)*axis)/1.7222222;
 let v=580.+62.*(161.-pt.y);
 let edges=opening(abs(pt.x)*62.,side);
 let hi=v-edges.x;
 let low=edges.y-v;
 let penumbra=4.63+6.67*lengthIn;
 let geometric=socketLight(pt,side,lengthIn);
 let soft=smoothstep(-penumbra,penumbra+.74,hi)*smoothstep(-penumbra*.657,penumbra*.789,low);
 let openingLight=mix(geometric,soft,.139);
 let uv=halfMap(clamp(q*vec2f(.824,-.824),vec2f(-.985),vec2f(.985)),side);
 let hairs=textureSampleLevel(eyeDetail,samp,uv,0.).a;
 let disk=1.-smoothstep(.931,1.206,length(q));
 return mix(.063,openingLight*(.214+.786*hairs),disk);
}
fn irisColor(p:vec2f,pupil:f32,side:f32,light:vec3f,slant:vec2f,irisPixel:f32)->vec3f{
 let r=length(p);
 let black=vec3f(.00132,.00157,.00215);
 let rim=vec3f(.009,.014,.016);
 let pixel=min(.164,irisPixel);
 if(r<pupil-.147){return black;}
 if(r>1.13){return rim;}
 let span=1.-pupil;
 let size=vec2f(textureDimensions(stroma,0));
 let footprint=max(size.x*.15915494/max(.257,r),size.y/(1.2*span));
 let lod=clamp(log2(max(.01,footprint*pixel*.857)),0.,f32(textureNumLevels(stroma)-1u));
 let gain=1.19-.285*smoothstep(.213,.526,pupil);
 let c=IrisChart(pupil,span,side,select(0,1,side>0.),lod,gain);
 // As the image gets small the finest geometry vanishes naturally into
 // the same footprint used by the pigment. Keep the large-scale relief.
 let detail=1.-smoothstep(.0041,.031,pixel);
 var z=irisZ(p,c).xy;
 if(detail>.002){
   let samples=i32(7.+detail*(10.+12.*length(slant)));
   z=mix(z,irisIntersection(p,slant,c,samples),detail);
 }
 let bed=p-slant*z.x;
 let threads=p-slant*z.y;
 let pigment=textureSampleLevel(pigmentField,skylineSampler,irisSample(bed,c),c.layer,lod);
 let mat=irisZ(bed,c);
 if(pigment.a<.002){return black;}
 let mesh=irisZ(threads,c);
 let trans=irisKey(bed,light,z.x);
 let k=trans.xyz;
 let stepX=max(max(.00084,6.05/size.x),.702*pixel);
 let dx=vec2f(stepX,0.);
 let dy=vec2f(0.,stepX);
 let east=irisZ(bed+dx,c).x;
 let west=irisZ(bed-dx,c).x;
 let north=irisZ(bed+dy,c).x;
 let south=irisZ(bed-dy,c).x;
 let ramp=vec2f(east-west,north-south)/(.00002+2.*stepX);
 let N=normalize(vec3f(-ramp,1.));
 let dp=dot(N,k);
 let incident=smoothstep(-.12,.38,light.z);
 var shade=vec2f(1.);
 if(detail>.005&&incident>.01){
    let count=i32(6.+13.*detail);
    shade=mix(shade,irisVisibility(bed,z.x,k,c,stepX,count),detail);
 }
 let cavity=clamp((east+west+north+south-4.*mat.x)/stepX,-1.,3.);
 let sky=clamp(mat.w-.067*cavity,.511,1.09);
 let alpha=clamp(mesh.z*.818,0.,.912);
 let occlusion=shade.x*mix(.411,1.,shade.y);
 let direct=clamp((dp+.075)/max(.48,k.z+.041),0.,1.96);
 let aperture=irisAperture(bed,z.x,k,side);
 let keyVisibility=.099+.901*aperture;
 let base=.403*sky+.91*direct*occlusion*keyVisibility;
 let lighting=mix(.888*sky+.139,base,incident)*trans.w;
 var color=pigment.rgb*(lighting/1.68);
 // The top web scatters a little of the transmitted light back to
 // the viewer, and its shadows fall on the lower, displaced surface.
 let tint=mix(vec3f(.181,.142,.079),vec3f(.116,.171,.181),smoothstep(.314,.68,(r-pupil)/span));
 let backlit=1.+.24*dot(normalize(k.xy+vec2f(.00001)),normalize(threads));
 let bridge=tint*backlit*(.731+.616*keyVisibility+.211*max(0.,dp));
 color=mix(color,bridge*trans.w,alpha);
 if(scene.range.w>1.){
   let clay=vec3f(.168)*(.159*sky+1.098*keyVisibility*occlusion*direct)+vec3f(.13*alpha);
   color=mix(color,clay,smoothstep(1.,2.,scene.range.w));
 }
 if(scene.range.w==3.){
   // Hold the material neutral. Only the visibility of the lamp
   // remains, including occlusion by the lace above each hollow.
   let visibility=aperture*occlusion*smoothstep(-.15,.25,light.z);
   let returnLight=vec3f(.021,.032,.051)*(.63+.38*sky);
   let key=vec3f(.209,.201,.188)*(.724+.197*direct+.129*sky);
   color=returnLight+key*visibility;
 }
 return mix(black,color,pigment.a);
}
// In perspective a strip of glass reflected off a convex surface is
// neither a rectangle nor a decal. Ray cast the inspection bay, key
// and return cards at the wet surface in room coordinates. Filter
// their thin frames by the angle occupied by a pixel in the mirror.
fn glassFrame(x:f32,r:f32,aa:f32)->f32{
 return 1.-smoothstep(-aa,aa,abs(x)-r);
}
fn bayReflection(w:vec3f,R:vec3f,L:vec3f,width:f32,glow:vec3f)->vec3f{
 let room=w-vec3f(0.,161.7,6.45);
 let night=scene.night.x;
 let frame=normalize(vec3f(.692*L.x,.0,.92+.335*L.z));
 let tangent=vec3f(frame.z,0.,-frame.x);
 let vertical=vec3f(0.,1.,0.);
 let reach=dot(frame,R);
 let span=(189.-dot(room,frame))/max(.083,reach);
 let hit=room+R*span;
 let p=vec2f(dot(tangent,hit),hit.y)/189.;
 let aa=clamp(width*(1.27+.382*length(p)),.0046,.129);
 let rail=.248+.157*L.y+.076*p.x;
 let y=p.y-rail;
 let keyFront=smoothstep(-.73,.353,L.z);
 let x=p.x+.039+.028*y;
 let present=smoothstep(.12,.497,reach);
 let sheet=glassFrame(x,.633,aa)*glassFrame(y-.201,.272,aa);
 let spine=max(glassFrame(x+.319,.024,aa),glassFrame(x-.283,.013,aa));
 let lower=glassFrame(y+.024,.013,aa);
 let clip=glassFrame(y+.071,.031,aa)*glassFrame(x-.318,.057,aa);
 let latch=max(clip,glassFrame(y+.002,.008,aa)*glassFrame(x+.119,.091,aa));
 let above=glassFrame(y-.079,.0046,aa)*(.204+.796*smoothstep(.137,.39,abs(x)));
 let shutters=abs(fract((y-.367)*20.9+.011*x)-.5);
 let slots=(1.-smoothstep(.019,.171,shutters))*(1.-smoothstep(.011,.049,aa));
 let fins=mix(.071,.73,smoothstep(.015,.218,y))*slots;
 let cutoff=glassFrame(x+.462,.193,aa)*smoothstep(.011,.097,y-.257*x);
 let intake=sheet*(1.-.968*spine)*(1.-.901*lower)*(1.-.795*above)*(1.-.831*latch)*(1.-fins)*(1.-.357*cutoff);
 let falloff=exp(-sq((p.x-.09)/.52)-sq((y-.138)/.242));
 let halo=exp(-sq((p.x-.09)/.657)-sq((y-.117)/.26));
 let bulb=exp(-sq((x-.138)/.078)-sq((y-.043)/.061));
 let window=mix(vec3f(.463,.689,.994),glow,.227+.338*falloff);
 let glass=window*(intake*(.124+.434*falloff)+.057*halo);
 let source=glow*(4.18*bulb*(.176+.824*intake)+.036*falloff);
 let glint=(source+glass)*(.225+.775*keyFront)*present;
 // A tall, cool silk to one side and a muted warm bounce from below.
 let port=normalize(vec3f(153.,20.,183.)-room);
 let left=dot(R,vec3f(port.z,0.,-port.x));
 let edge=dot(R,normalize(cross(port,vec3f(port.z,0.,-port.x))));
 let facing=smoothstep(.7,.926,dot(R,port));
 let channel=glassFrame(left,.046,aa)*glassFrame(edge-.05,.205,aa);
 let narrow=glassFrame(left+.076,.0064,aa)*glassFrame(edge+.061,.097,aa);
 let flag=1.-.876*glassFrame(edge+.01,.0064,aa);
 let kick=vec3f(.398,.684,1.)*facing*(.207*channel*flag+.132*narrow+.04*exp(-sq(left/.16)-sq(edge/.329)));
 let lowerFill=vec3f(.019,.012,.009)*exp(-sq((R.y+.624)/.291))*smoothstep(-.18,.672,R.z);
 let sky=vec3f(.013,.021,.039)*smoothstep(.13,.788,R.y);
 var field=vec3f(0.);
 if(night>.0){
   let lod=clamp(log2(max(1.,width*978.)),.496,4.99);
   // The sky is already toned for the photographic response. Direct
   // reflection here is a few percent of it, except at grazing angles.
   let sunlight=normalize(vec3f(.522,.078,-.854));
   let footprint=max(.019,width);
   let glint=exp(-sq(length(R-sunlight)/footprint))*min(1.,sq(.046/footprint));
   field=throughGlass(w,R,lod)*.051+vec3f(1.,.741,.461)*glint*.432;
 }
 return glint*(1.-.289*night)+kick*(1.-.493*night)+sky+lowerFill+field*night;
}
fn ocular(o:Out,V:vec3f,L:vec3f,footprint:f32)->vec3f{
 let p=o.uv.xy;let side=o.uv.z;
 let t=lidU(abs(p.x-639.));
 let arcs=opening(abs(p.x-639.),side);
 let closed=arcs.x;
 let lo=arcs.y-p.y;let hi=p.y-closed;

 let local=transpose(mat3x3f(scene.bones[2][0].xyz,scene.bones[2][1].xyz,scene.bones[2][2].xyz));
 // Skin coordinates stretch as the cheek raises the lower lid. Locate
 // the corneal cap in skull space so its pupil remains circular.
 let globe=local*(o.w-scene.bones[2][3].xyz);
 let xy=(globe.xy-vec2f(3.008*side,161.032))*vec2f(1.7222222,-1.7222222);
 // The virtual wet surface touches the lid mesh at the apex.
 // In iris radii it is z = -.4(x²+y²). Intersect the camera ray
 // before tracing its refraction to the deeper pigment plane.
 let axis=capAxis(side);
 let X=normalize(cross(vec3f(0.,1.,0.),axis));
 let Y=cross(axis,X);
 let view=local*V;
 let apex=capCentre(side);
 let frame=transpose(mat3x3f(X,Y,axis));
 let eyeRay=frame*view;
 let g=frame*(globe-apex)*1.7222222;
 let c=g.z+.4*dot(g.xy,g.xy);
 let h=eyeRay.z+.8*dot(g.xy,eyeRay.xy);
 let disc=h*h-1.6*dot(eyeRay.xy,eyeRay.xy)*c;
 let offset=clamp(-2.*c/max(.001,h+sqrt(max(.00001,disc))),-.51,.51);
 let pCap=g.xy+eyeRay.xy*offset;
 let surf=vec3f(pCap,-.4*dot(pCap,pCap));
 let cornea=normalize(vec3f(.8*pCap,1.));
 let ray=refract(-eyeRay,cornea,1./1.336);
 let dist=max(0.,.642+surf.z)/max(.17,-ray.z);
 let hit=surf.xy+ray.xy*min(1.25,dist);
 let d=hit*vec2f(.972,-.972);
 let radial=length(pCap);
 let r=length(d);
 let projection=xy*vec2f(1.,-1.);
 let scleraN=normalize(vec3f(projection*.51+vec2f(.085*side,0.),1.-min(1.3,dot(xy,xy))*.119));
 let rimSlope=smoothstep(.918,1.181,radial);
 let cap=mix(transpose(frame)*cornea,scleraN,rimSlope);
 let N=normalize(mix(transpose(local)*cap,normalize(o.n),.092*rimSlope));
 let R=reflect(-V,N);
 let lashUV=halfMap(clamp(pCap*.824,vec2f(-.989),vec2f(.989)),side);
 let mirror=textureSampleLevel(eyeDetail,samp,lashUV,0.).r;
 let hoodShade=mix(mix(.143,1.,mirror),1.,max(rimSlope,smoothstep(.0066,.033,footprint)));
 let glow=mix(vec3f(1.05,.931,.737),vec3f(.74,.91,1.),scene.fx.x);
 let nv=clamp(dot(N,V),0.,1.);
 // Unpolarized Fresnel reflection at the curved wet interface.
 let eta=1.336;
 let cosine=sqrt(max(.0,1.-(1.-nv*nv)/(eta*eta)));
 let rs=(nv-eta*cosine)/(nv+eta*cosine);
 let rp=(eta*nv-cosine)/(eta*nv+cosine);
 let fres=.5*(rs*rs+rp*rp);
 let incomingLight=local*L;
 let axisLight=vec3f(dot(incomingLight,X),-dot(incomingLight,Y),dot(incomingLight,axis));
 let slant=ray.xy*vec2f(1.,-1.)/max(.3,-ray.z);
 let irisPixel=footprint*1.7222222/max(.55,dot(view,axis));
 let iris=irisColor(d,scene.fill.x,side,axisLight,slant,irisPixel);
 let pink=smoothstep(1.037,2.273,abs(xy.x));
 let vein=noise(xy*vec2f(4.2,22.)+noise(xy*2.77)*3.71);
 let white=mix(vec3f(.663,.634,.62),vec3f(.488,.267,.233),pink);
 let veins=noise(vec2f(xy.x*7.,xy.y*34.+3.*noise(xy*3.))+.3);
 // Tiny vessels enter from either corner, branching and fading well
 // before the edge of the cornea. The surface glint remains unbroken.
 let ducts=smoothstep(.841,1.79,abs(xy.x));
 let branchPoint=abs(xy.x)-1.738+.27*noise(xy*2.11+side);
 let oxy=xy+vec2f(.312,1.617)*side;
 let line=xy.y*5.39+.628*noise(oxy*5.27)+.126*noise(oxy*19.06)+.657*sin(xy.x*4.61+xy.y*2.7)+.034*vein;
 let d1=abs(fract(line)-.5);
 let d2=abs(fract(line+1.4*min(0.,branchPoint)+.064*veins)-.5);
 let baseVein=exp(-sq(d1/.054))+.33*exp(-sq(d1/.159));
 let spread=baseVein+.539*exp(-sq(d2/.047))*(1.-smoothstep(-.173,.0,branchPoint));
 let vessel=spread*ducts*(.074+.926*noise(oxy*2.78))*smoothstep(.08,.86,vein);
 // A few longer capillaries split as they approach the limbus.
 let a=abs(xy.x);
 let q=xy.y+side*.09;
 let ebb=noise(oxy*vec2f(6.871,2.22));
 let stem=q-.263*xy.x+.064*ebb+.237*noise(vec2f(a*1.98,side))+.017*veins;
 let path=stem+select(.235,-.424,xy.x>0.);
 let twist=path-.397*(a-1.516)+.022*ebb;
 let reach=smoothstep(.99,1.472,a)*(1.-smoothstep(1.86,2.06,a));
 let branch=exp(-sq(twist/.009))*(1.-smoothstep(1.45,1.52,a));
 let veinMask=(exp(-sq(path/.012))+.61*branch)*reach;
 // Fine conjunctival vessels, distinct on the two sides. Roots branch at
 // the corners, then narrow and disappear before crossing the limbus.
 let bed=vec2f(xy.x,xy.y)*vec2f(1.,1.37)+vec2f(11.,5.3)*side;
 let stepV=noise(bed*vec2f(2.1,3.31));
 let bend=.169*stepV+.062*noise(bed*8.57)+.021*noise(bed*20.42);
 let v0=xy.y+.48*bend+.204*(stepV-.51)+.138*sin(xy.x*2.51+side);
 let v1=xy.y-.096*(a-1.421)+.129+.063*stepV-bend;
 let v2=v0+.262*(1.673-a)+.028*(vein-.513);
 let capillary=exp(-sq(v0/.01))+.466*exp(-sq(v1/.0067))+.61*exp(-sq(v2/.0072))*(1.-smoothstep(1.57,1.724,a));
 let taper=smoothstep(1.04,1.71,radial)*(.471+.705*vein);
 let network=(.61*capillary+.129*spread)*taper*(1.-smoothstep(.009,.041,footprint));
 let pinkness=1.17*vessel+.418*veinMask+network;
 let sclera=white*(.501+.092*veins)*vec3f(1.,1.-.342*pinkness,1.-.398*pinkness);
 let edgeNoise=.016*(veins-.5);
 let limbus=.916*radial+.084*r;
 let scleraWeight=smoothstep(.975,1.118,limbus+edgeNoise);
 // A fraction of oblique light travels to the far side of the
 // translucent limbus. Only a narrow arc around it returns light.
 let entry=dot(axisLight.xy,-pCap*vec2f(1.,-1.))/max(.001,radial);
 let arcGlow=exp(-sq((limbus-1.059+edgeNoise*.676)/.031))*pow(max(.0,entry),3.);
 let edgeLight=vec3f(.099,.159,.176)*arcGlow*smoothstep(-.32,.174,axisLight.z);
 let ball=mix(iris,sclera,scleraWeight)+edgeLight;
 let lateral=(local*L).x*side;
 let scleraShadow=mix(.361,.982,smoothstep(-3.,33.,hi-7.*lateral*(t-.5)));
 let lashShadow=mix(.317,1.,smoothstep(0.,11.,hi));
 let socket=(.367+.604*sin(3.14159*t))*mix(.92,scleraShadow,scleraWeight)*mix(.472+.528*lashShadow,lashShadow,scleraWeight)*(.568+.432*smoothstep(-.48,13.,lo));
 let indirect=vec3f(.314,.348,.408);
 let visible=.29+.71*max(dot(N,L),0.);
 let hood=shadow(o.w,N);
 let shaded=ball*(indirect+glow*visible*.94)*socket*(.78+.22*hood);
 let pigment=select(shaded,mix(iris,shaded,.19+.81*scleraWeight),scene.range.w==3.);
 let glass=bayReflection(o.w,R,L,2.571*footprint/max(.48,nv),glow);
 let exposed=smoothstep(-1.,11.,hi)*smoothstep(-1.,8.,lo);
 let fade=mix(.296,1.,smoothstep(.18,.69,nv));
 let highlight=glass*exposed*fade*(1.-.797*rimSlope)*min(2.,fres/.02065);
 // A wet, concave contact line between the lower lid and globe.
 // Eye X and Y are in iris radii. Measure the reflected light along
 // the changing tangent of the margin. Only a narrow arc can return
 // the source, even when the whole film is in the light.
 let H=normalize(local*(V+L)+vec3f(.0001));
 let ridgeLight=H.x;
 let slopeY=(.13-.322*cos(3.141593*t))*side;
 let wetX=(xy.x+.124*side)*.497;
 let tangent=normalize(vec3f(1.,slopeY,-wetX+.133*slopeY));
 let scale=abs(dot(H,tangent));
 let split=noise(vec2f(p.x*.129,.054*p.x+19.14*side));
 let fine=noise(vec2f(p.x*.651,27.85+split));
 let lay=.794+.32*split+.105*(fine-.5);
 let tear=lo-(2.68+1.891*arcs.z+.65*lay);
 let pool=exp(-sq((t-.156)/.065));
 let bead=exp(-sq(scale/.232));
 let rim=(.34+.66*smoothstep(.014,.664,nv))*smoothstep(0.,10.,hi)*
     smoothstep(.021,.193,t)*(1.-smoothstep(.751,.946,t));
 let gleam=exp(-sq((tear-.148)/(.582+.126*pool)))*(.24+.76*fine);
 let band=exp(-sq(tear/1.535))*smoothstep(.32,4.8,hi);
 let polish=smoothstep(.137,.798,split+.099*(fine-.56));
 let glimmer=gleam*rim*(.041+.062*fine+.075*pool+.602*bead*polish);
 let droplet=vec3f(.879,.939,1.)*(.014+.067*bead)*band*rim*(.51+.49*split);
 let film=glimmer*(.591+.409*hood);
 let horizonLight=exp(-sq((R.y-.046)/.163));
 let bevel=(1.-smoothstep(-.1,.496,nv))*smoothstep(-.4,.138,nv);
 let lobe=smoothstep(.024,.56,abs(view.x));
 let fadeSun=smoothstep(-.71,.66,dot(L,N));
 let prism=pow(max(0.,.5+.5*R.y),4.)*.107;
 let arcLight=(.033+.085*horizonLight+prism)*(.443+.557*fadeSun);
 let capFilm=bevel*(1.-smoothstep(.681,1.118,r))*arcLight;
 let vitreous=vec3f(.018,.033,.058)*pow(1.-nv,3.)*smoothstep(.0,.349,nv);
 let veil=vitreous+vec3f(.689,.852,1.)*capFilm;
 let ambientRim=exp(-sq((R.y+.054)/.054))*exp(-sq((R.x-.697)/.24));
 let coat=hoodShade*highlight*(.785+.215*hood)+
   (veil*mix(.444,1.,lobe)+vec3f(.041,.051,.069)*ambientRim)*socket;
 // The silhouette reflects nearby skin and the broad room fill. At
 // grazing incidence the front surface obscures the deeper pigment.
 let contactRay=local*R;
 let noseWeight=smoothstep(.01,.63,-side*contactRay.x);
 let faceReflection=mix(vec3f(.192,.123,.077),vec3f(.306,.178,.119),noseWeight);
 let ceiling=mix(vec3f(.262,.329,.419),vec3f(.147,.228,.39),scene.night.x);
 let reflected=mix(faceReflection,ceiling,.22+.72*smoothstep(-.63,.46,contactRay.z+.29*contactRay.y));
 let specVisibility=1.-smoothstep(.0,1.,scene.range.w);
 let opticalMask=(.17+.83*smoothstep(.224,1.61,hi))*(1.-.64*rimSlope)*specVisibility;
 let transmission=min(.992,(1.-fres)*1.02);
 // At grazing angles the projected cap is only a few millimetres
 // deep. Trace the room on the curved interface all the way out to
 // its tangent. A narrow rim catches the far lid and the ceiling.
 let grazing=1.-smoothstep(.016,.426,nv);
 let spreadAngle=1.-smoothstep(.045,.737,eyeRay.z);
 let depthThrough=max(.0,.642+surf.z);
 let front=dot(cornea,eyeRay);
 let arcWidth=.346+spreadAngle*.144;
 let cup=1.-smoothstep(.03,arcWidth+.137,front);
 let window=spreadAngle*cup*(1.-smoothstep(.736,1.13,radial));
 let outer=smoothstep(.027,.24,depthThrough);
 let chamber=window*outer;
 let farLid=smoothstep(.33,.87,-contactRay.y);
 let lidRay=faceReflection*(.29+.41*hoodShade);
 let canopy=.093+.183*exp(-sq((contactRay.y-.059)/.232))+.16*smoothstep(.29,.83,contactRay.y);
 let air=ceiling*(.166+canopy)+faceReflection*.124;
 let returnRay=mix(air,lidRay,farLid)*(.427+.573*hoodShade);
 let bevelTint=mix(reflected*(.376+.338*hoodShade),returnRay,window);
 let scatter=mix(pigment,reflected*(.391+.259*hoodShade),.411*grazing+.009*(1.-nv));
 let transmissionAngle=transmission*(1.-.803*chamber);
 let glassColor=mix(bevelTint,scatter,transmissionAngle);
 let grazingRim=exp(-sq((front-.073)/.056));
 let thinStrip=(.018+.191*canopy+.118*prism)*grazingRim;
 let shape=chamber*(.007+thinStrip)*(.311+.689*socket);
 // A cool diffusion cloth at the side of the room is only visible
 // around the pole of the cornea when the observer is off-axis.
 // Its lower hem is reflected on the dome above the shaded limbus.
 let flagN=normalize(vec3f(-.808*side,.151,.73));
 let flagU=normalize(vec3f(flagN.z,0.,-flagN.x));
 let flagV=cross(flagN,flagU);
 let through=dot(R,flagN);
 let point=R/max(.217,through);
 let u=dot(point,flagU)*side;
 let v=dot(point,flagV)-.09*u;
 let fuzz=clamp(.008+2.17*footprint/max(.27,front),.012,.12);
 let hem=glassFrame(v+.051,.222,.008+fuzz);
 let silk=glassFrame(u-.019,.577,.002+fuzz)*hem;
 let portLight=smoothstep(.637,.814,through)*smoothstep(.13,.292,contactRay.z);
 let grade=exp(-sq((v+.018)/.258)-sq((u+.254)/.381));
 let warm=vec3f(.037,.019,.011)*exp(-sq((v+.376)/.19));
 let card=warm+vec3f(.728,.87,1.)*(silk*(.169+.634*grade)+.026*grade);
 let glancing=smoothstep(.316,.898,abs(eyeRay.x));
 let reflectFill=portLight*card*exposed*hoodShade*glancing*min(1.,.145+3.87*fres)*(.18+.82*outer)*(1.-.673*scene.night.x);
 let rimDepth=length(pCap);
 let bottom=smoothstep(.04,.683,-pCap.y);
 let rimReturn=vec3f(.073,.041,.028)*bottom;
 let sheath=chamber*smoothstep(.489,.741,rimDepth)*smoothstep(.057,.193,nv);
 let shade=smoothstep(1.76,14.5,hi)*(.434+.566*smoothstep(1.76,17.61,lo));
 let rimMix=mix(glassColor,rimReturn,.449*sheath);
 let gel=mix(pigment,rimMix,opticalMask)+(coat+reflectFill*(.134+.866*shade)+shape*vec3f(.741,.873,1.))*specVisibility;
 let color=gel*(1.-.161*band)+droplet;
 let open=hi/max(.01,lo+hi);
 let slope=t+.011*(veins-.5)+.014*sin(open*5.08)+.015*(open-.62);
 // The nasal end has two lobes. A damp raised fold catches light
 // in front of the small pink mound. The duct is set back from it.
 let arc=.116+.032*(open-.481)+.018*sin(open*5.6);
 let fold=exp(-sq((slope-arc)/.014)-sq((open-.511)/.382));
 let bud=exp(-sq((t-.068)/.038)-sq((open-.584)/.34));
 let recess=exp(-sq((t-.095)/.013)-sq((open-.511)/.273));
 let corner=vec3f(.226,.088,.073)*(.633+.398*visible)*(.729+.227*vein+.137*veins);
 let glint=exp(-sq((t-.057-.024*ridgeLight+.016*(open-.412))/.013)-sq((lo-3.37)/1.06));
 let beadGlint=exp(-sq((slope-arc+.086*(open-.69))/.008)-sq((open-.654)/.122));
 let wall=exp(-sq((open-.274+.024*side)/.076)-sq((t-.068)/.064));
 let canthus=corner*(.686+.59*bud+.717*fold-.406*recess-.211*wall+.118*fine);
 let curl=lo-(3.1+.57*split+.772*sin(71.*t+ridgeLight*4.));
 let speck=exp(-sq((slope-.075+.004*ridgeLight)/.011)-sq((open-.476+.05*H.y)/.068));
 let glaze=exp(-sq(curl/.571))*exp(-sq((t-.096)/.035))*(.17+.83*fine);
 let grainPoint=noise(vec2f(p.x*.492+side*71.,p.y*.531));
 let pinLight=exp(-sq((open+.169*ridgeLight-.652)/.126)-sq((slope-.091)/.042));
 let glints=pow(smoothstep(.43,.844,grainPoint),2.)*pinLight;
 let dots=.853*glint+1.35*beadGlint+.729*speck+1.79*glaze+.753*glints;
 // At the rounded inner turn the fold disappears into skin. Its
 // colour is transmitted through the wet line, with little liner here.
 let poolTone=vec3f(.252,.119,.081)*(.49+.31*visible);
 let basin=mix(poolTone,vec3f(.094,.034,.027),smoothstep(.0,.071,t));
 let cover=smoothstep(.012,.074,t)*smoothstep(.02,.19,open)*(1.-smoothstep(.83,1.07,open));
 let lacrimal=mix(basin,canthus+dots*vec3f(.413,.31,.281)*(.319+.624*veins),cover);
 let temporal=smoothstep(.72,.948,t);
 let edge=mix(vec3f(.015,.005,.006),vec3f(.139,.056,.051),smoothstep(0.,4.,hi));
 let roll=hi/(1.+.166*temporal);
 let margin=mix(edge*(.51+.42*visible),color,smoothstep(-.38,2.17+temporal*5.,min(lo,roll)));
 let damp=mix(lacrimal,margin,smoothstep(.088,.157,slope));
 let tail=vec3f(.151,.051,.035)*(.351+.173*veins+.081*visible);
 let wet=mix(damp,tail,smoothstep(.861,.987,t));
 return wet+film*vec3f(.969,.954,1.);
}


// The indication is live. The flight director moves with the chest
// frame, including inversion during a roll. The second display shows
// air flow driven by the same signal as rib motion.
// Read the indications separately for the editable poses. Their brightness
// follows the attitude of the torso. Reflections belong to the cover glass.
fn dialEmission(p:vec2f,u:vec2f,v:vec2f,r:f32,flight:bool)->vec3f{
 let wide=r<1.7;
 let scale=vec2f(491.,770.)/vec2f(2048.,1600.);
 let origin=vec2f(select(1033.,1545.,flight),812.)/vec2f(2048.,1600.);
 let label=textureSampleGrad(atlas,samp,origin+scale*p,scale*u,scale*v).rgb;
 let point=(p-vec2f(.5,.441))*vec2f(1.,r);
 let rho=length(point);let angle=atan2(point.x,-point.y);
 let span=select(.417,.313,wide);
 let q=point/span;
 let d=rho/span;
 let aqua=vec3f(.049,1.1,1.34);
 let ember=vec3f(1.61,.442,.063);
 let ice=vec3f(.812,.96,.972);
 let w=max(.003,.6*max(length(u*vec2f(1.,r)),length(v*vec2f(1.,r))))/span;
 let subpixel=1.-smoothstep(.082,.296,w);
 let line=1.-smoothstep(max(0.,.018-w),.018+w,abs(d-.824));
 let fine=1.-smoothstep(.009,.01+w,abs(d-.996));
 let tick=abs(fract(angle*5.729578+.5)-.5);
 let longer=abs(fract(angle*1.909859+.5)-.5)<.08;
 let scaleN=select(.052,.131,longer);
 let mark=1.-smoothstep(.067,.081+5.7*w,tick);
 let rc=smoothstep(.982-scaleN-w,.992-scaleN+w,d)*(1.-smoothstep(.979-w,.997+w,d));
 var light=vec3f(.004,.011,.016)+.72*pow(label,vec3f(2.2));
 light+=aqua*subpixel*(.18*fine+.63*mark*rc+.53*line);
 let body=scene.bones[1];
 let bank=atan2(body[0].y,body[1].y);
 let pitch=asin(clamp(body[2].y,-1.,1.));
 let area=1.-smoothstep(.78-w,.794+w,d);
 if(flight){
   // The horizon is horizontal in world space when she rolls.
   let rb=vec2f(cos(bank),sin(bank));
   let v2=vec2f(dot(q,rb),dot(q,vec2f(-rb.y,rb.x))-.852*pitch);
   let base=abs(v2.y);
   let sky=mix(vec3f(.02,.136,.245),vec3f(.098,.039,.018),smoothstep(-w,w,v2.y));
   let grade=abs(fract(v2.y*3.3+.5)-.5);
   let ruler=smoothstep(.18,.243,abs(v2.x))*(1.-smoothstep(.378,.458,abs(v2.x)));
   let level=1.-smoothstep(.013,.017+w,base);
   let ladder=(1.-smoothstep(.019,.036+w*3.3,grade))*ruler;
   let s=abs(q.x);
   let chevron=length(vec2f(s-clamp(s,.0,.188),q.y+.114-.784*clamp(s,0.,.188)));
   let wings=length(vec2f(s-clamp(s,.274,.586),q.y+.052));
   let reticle=1.-smoothstep(.028,.034+w,min(wings,chevron));
   let dart=1.-smoothstep(.047,.062+w,abs(v2.x)*1.42+abs(dot(q,vec2f(-rb.y,rb.x))+.92)*.706);
   light+=(sky+subpixel*(ice*(.76*level+.28*ladder)+ember*reticle))*area+subpixel*ember*dart;
   // A small strip of sunk metal under the lower sapphire edge.
   let lane=clamp(i32(floor((p.x-.092)*6.)),0,4);
   let value=u32(round(abs(bank)*57.29578));
   let idx=array<u32,5>(select(10u,11u,bank<0.),value/100u,(value/10u)%10u,value%10u,12u);
   let inside=vec2f((p.x-.092)*6.-f32(lane),(p.y-.829)*6.24);
   let st=(vec2f(3.+78.*f32(idx[lane]),1181.)+clamp(inside,vec2f(.0),vec2f(1.))*vec2f(76.,133.))/vec2f(2048.,1600.);
   let grad=vec2f(76.*6./2048.,133.*6.24/1600.);
   let symbol=textureSampleGrad(atlas,samp,st,grad*u,grad*v).rgb;
   let ink=select(0.,1.,all(abs(inside-.5)<vec2f(.5)));
   light+=aqua*sq(symbol.g)*ink*subpixel;
 }else{
   let rise=.5+.5*clamp(scene.response[0].w,-1.,1.);
   let arc=smoothstep(-2.46,-2.33,angle)*(1.-smoothstep(.47+1.88*rise,.57+1.88*rise,angle));
   let swept=1.-smoothstep(.064,.073+w,abs(d-.639));
   let split=abs(fract(angle*3.183099+.5)-.5);
   let separator=smoothstep(.049,.11+1.72*w,split);
   light+=(.061+.762*arc)*aqua*separator*swept*area*subpixel;
   let x=(p.x-.08)/.84;
   let bar=fract(x*16.);
   let aa=16.*max(abs(u.x),abs(v.x))/.84;
   let fill=mix(1.-smoothstep(max(0.,.314-aa),.314+aa,abs(bar-.5)),.63,smoothstep(.21,.56,aa));
   let gauge=step(0.,x)*step(x,1.)*fill*(1.-smoothstep(.051,.062,abs(p.y-.896)));
   light+=mix(aqua,ember,step(.843,x))*(.051+.871*(1.-smoothstep(.118+.76*rise,.26+.76*rise,x)))*gauge*subpixel;
 }
 return light;
}
fn instrumentDisplay(p:vec2f,u:vec2f,v:vec2f,r:f32,flight:bool,N:vec3f,V:vec3f,L:vec3f)->vec3f{
 let light=dialEmission(p,u,v,r,flight);
 let ice=vec3f(.812,.96,.972);
 let R=reflect(-V,N);
 let fr=pow(1.-max(.0,dot(V,N)),3.);
 let plate=panelLight(R,L,vec2f(.133,.351));
 let clear=panelLight(R,vec3f(.904,.513,-.73),vec2f(.064,.821));
 let edge=smoothstep(.0,.046,min(.5-abs(p.x-.5),(.5-abs(p.y-.5))*r));
 return light*(.68+.32*edge)*(.988-.66*fr)+ice*(.146*plate.x+.042*plate.y+.091*clear.x+.044*clear.y+.142*fr);
}
// A lock stitch in the pattern plane. The upper thread arches between
// two needle holes and dives into the facing at each end. Resolve the
// rounded thread and its twist before averaging to a continuous seam.
fn lockStitch(col:vec3f,base:vec3f,gn:vec3f,across:vec3f,along:vec3f,
 V:vec3f,L:vec3f,light:f32,key:vec3f,fill:vec3f,
 st:vec2f,du:vec2f,dv:vec2f,width:f32,m:i32)->vec3f{
 let back=st.x>.5*width;
 let side=select(1.,-1.,back);
 let edge=select(st.x,width-st.x,back);
 if(edge>.653){return col;}
 let period=select(.307,.267,m==18||m==17);
 let inset=min(width*.336,select(.213,.176,m==18));
 let s=st.y/period+select(.0,.39,back);
 let k=floor(s);let y=(fract(s)-.5)*period;
 let drift=.0083*sin(st.y*3.87+side)+.0045*sin(st.y*7.039);
 let x=edge-inset-drift;
 let duv=vec2f(length(vec2f(du.x,dv.x)),length(vec2f(du.y,dv.y)));
 let footprint=max(duv.x,.52*duv.y);
 let filterU=.004+.467*duv.x;
 let visible=1.-smoothstep(.036,.161,footprint);
 let twistGain=1.-smoothstep(.009,.037,footprint);
 let U=across*side;let T=along;
 let hole=vec2f(x,.5*period-abs(y));
 let pit=exp(-dot(hole*vec2f(17.,21.),hole*vec2f(17.,21.)));
 let well=exp(-sq(x/.074))*(.206+.062*cos(s*6.283185));
 let threadR=select(.024,.027,m==16||m==21);
 let end=max(.0,abs(y)-period*.369);
 let d=length(vec2f(x,end));
 let aa=filterU+.54*duv.y*smoothstep(.0,.039,end);
 let soft=min(1.,.94*threadR/max(.00001,aa));
 let coverage=(1.-smoothstep(max(0.,threadR-aa),threadR+aa,d))*soft;
 let hue=hash(vec2f(side,k));
 let xx=clamp(x/threadR,-.999,.999);
 let slope=sign(y)*(.267*pow(abs(y)/(.5*period),2.)+end/threadR);
 let roll=asin(xx);
 let phase=roll*2.+y*118.+hue*.841;
 let twist=twistGain*cos(phase);
 let angle=roll*.863+.264*twist;
 let fibreN=normalize(gn*max(.128,cos(angle))+U*sin(angle)+T*(slope-.153*twist));
 let H=normalize(V+L);
 let gloss=pow(max(0.,dot(fibreN,H)),39.);
 let diffuse=clamp(.35+.65*dot(fibreN,L),0.,1.);
 let reflected=pow(max(0.,1.-sq(dot(T,H))),24.)*(.09+.91*max(0.,dot(fibreN,H)));
 let pale=smoothstep(.194,.57,base.g);
 let strand=mix(vec3f(.107,.122,.134)+.238*base,vec3f(.388,.348,.286),pale);
 let thread=strand*(key*(.185+.793*diffuse*light)+fill*.205)
           +key*(gloss*.334+reflected*.048)*(.12+.88*light);
 let lint=thread*(.861+.216*hue+.166*twist)*(1.-.593*pit);
 let shadow=1.-visible*(.507*pit+.79*well+.19*exp(-sq((x+.024*dot(U,L))/.041)))*(1.-.253*pale);
 let pinch=exp(-sq((edge-.07)/(.047+.08*duv.x)));
 let hem=.743+.257*smoothstep(.0,.146,edge);
 let core=col*hem*shadow+vec3f(.027,.029,.031)*pinch*(.39+.61*max(0.,dot(gn,L)))*light*visible;
 let fine=mix(core,lint,coverage);
 let distant=exp(-sq(x/(.064+.37*duv.x)))*(1.-smoothstep(.066,.215,footprint));
 return mix(core+distant*strand*.142*(.34+.66*light),fine,visible);
}
// Directional gathering in the pattern. Keeping phase in material space
// avoids a spinning wave train as the two principal strains cross. The
// compressed directions recruit short ripples. A perpendicular stretch
// takes the slack back up at the transition to a taut panel.
fn gatherMode(q:vec2f,e:vec3f,axis:vec2f,frequency:f32,jitter:f32)->vec3f{
 let wd=axis*axis;
 let stress=dot(wd,e.xy)+2.*axis.x*axis.y*e.z;
 let amt=smoothstep(.021,.219,stress);
 let u=dot(q,axis);let v=dot(q,vec2f(-axis.y,axis.x));
 let phase=u*frequency+jitter+.62*sin(.552*v+.354*u+1.38*jitter)+.537*sin(.733*u+.117*v+jitter);
 let envelope=.5+.5*sin(.38*v+.601*u-jitter);
 let rim=sin(phase)+.241*sin(2.*phase+.214);
 let strand=cos(phase)+.1205*cos(2.*phase+.214);
 return vec3f(axis*rim,strand)*(amt*(.094+.922*envelope*envelope));
}
fn fineGather(st:vec2f,e:vec3f,phase:f32)->vec3f{
 let a=gatherMode(st,e,vec2f(.423,.906),3.064,1.35+phase);
 let b=gatherMode(st,e,vec2f(-.562,.827),3.671,3.38-phase);
 let c=gatherMode(st,e,vec2f(.074,.997),5.173,.714-.71*phase);
 let d=gatherMode(st,e,vec2f(-.961,.279),4.188,phase-.924);
 return a+.91*b+.508*c+.79*d;
}
// Visible control under each covered sample. Values below 32768
// address a physical hair node, higher values select a pose control.
// Work in the undeformed chart so the regions travel with the joints.
struct SurfacePixel {
 @location(0) color:vec4f, @location(1) control:u32
}
fn controlRegion(o:Out)->u32{
 let p=o.rest;
 let b=o.joint;
 let m=o.mat;
 let s=select(0u,1u,p.x>0.);
 if(b==2u){
   if(m==28||m==29){return 6u+s;}
   let x=abs(p.x);
   if(m==10||(p.z>5.33&&abs(p.y-160.98)<1.04&&abs(x-3.035)<1.61)){return 3u+s;}
   if(p.z>5.14&&abs(p.y-162.86)<1.012&&abs(x-3.03)<2.217){return 5u;}
   if((m>=12&&m<=15)||(p.z>6.381&&abs(p.y-154.12)<1.35&&x<2.711)){return 2u;}
   return 1u;
 }
 if(b==59u||b==60u){return 6u+s;}
 if(b>=55u&&b<59u){return 26u;}
 if(b>=61u){return select(22u,24u,p.z>6.704)+s;}
 if(b>=50u){
    if(p.y>91.13||(p.y>85.28&&p.z<-.37)){return 9u;}
    return select(20u,22u,p.y<46.1)+s;
 }
 if(b==21u||b==43u){return 10u+s;}
 if(b>=3u&&b<43u){
    let arm=select(3u,25u,b>=25u);
    if(b==arm){return select(10u,12u,p.y<129.)+s;}
    if(b==arm+1u){return select(12u,14u,p.y<111.54)+s;}
    return select(16u,18u,b>arm+2u||p.y<74.39)+s;
 }
 return select(8u,9u,p.y<109.62);
}
// The in-plane stretch tensor is U=I-gather. Its determinant
// is the current patch area divided by its sewn reference area.
// Encode half-percentage-point steps in unused picking bits.
// Zero is reserved for rigid parts and the uncovered skin.
fn clothArea(o:Out)->u32{
 if(o.mat<16||o.mat>21||o.mat==19||o.clothWidth==0.){return 0u;}
 if(o.gather.y<.25){return 0u;}
 let area=o.gather.x/o.gather.y;
 return 512u+u32(round(200.*clamp(area,.0,3.55)))-200u;
}
fn strainView(o:Out,N:vec3f,V:vec3f,L:vec3f)->vec4f{
 let code=clothArea(o);
 let change=(f32(code)-512.)*.005;
 let bend=select(vec3f(.029,.644,1.15),vec3f(1.24,.186,.021),change>0.);
 let color=mix(vec3f(.156,.187,.219),bend,smoothstep(.0,.228,abs(change)));
 let high=select(vec3f(.294,1.1,1.21),vec3f(1.241,.696,.139),change>0.);
 let textile=mix(color,high,smoothstep(.243,.534,abs(change)));
 let skin=select(vec3f(.048,.059,.069),vec3f(.155,.15,.145),o.mat==1||o.mat==2||o.mat==11||o.mat==12);
 let base=select(skin,textile,code!=0u);
 let lit=pow(clamp(.62+.38*dot(N,L),.0,1.),1.18);
 let rim=pow(clamp(1.-abs(dot(N,V)),.0,1.),4.);
 return finish(base*(.46+.623*lit)+.091*rim,o.pos.xy);
}
@fragment fn suitFS(o:Out,@builtin(front_facing) front:bool)->SurfacePixel{
 // Cloth area codes start at 312. The low codes identify the dominant
 // bone without changing the 5-bit drag region or the stored depth.
 let area=select(0u,clothArea(o),scene.stage.z==3.);
 let bits=select(o.anchor,area,area!=0u)<<5u;
 return SurfacePixel(shadeModel(o,front,true),bits|(32768u+controlRegion(o)));
}
@fragment fn pickFS(o:Out,@builtin(front_facing) front:bool)->SurfacePixel{
 let bits=select(0u,clothArea(o)<<5u,scene.stage.z==3.);
 return SurfacePixel(shadeModel(o,front,false),bits|(32768u+controlRegion(o)));
}
@fragment fn fs(o:Out,@builtin(front_facing) front:bool)->@location(0) vec4f{
 return shadeModel(o,front,true);
}
// The crown is a cut mesh. Under the bezel, follow the transmitted
// ray against two rings of pavilion faces in a gem-local reference
// frame. This keeps the dark spokes, the return from the seat and
// the surface reflection independent when the hinge swings.
fn stoneReturn(o:Out,inward:vec3f,key:vec3f,soft:f32,occ:f32)->vec3f{
 let turn=sign(o.rest.x);
 let stud=o.joint==2u;
 let bone=scene.bones[o.joint];
 let axis=select(-bone[1].xyz,bone[0].xyz*turn,stud);
 let up=select(bone[0].xyz,bone[1].xyz,stud);
 let across=bone[2].xyz;
 let frame=mat3x3f(up,across,axis);
 let head=o.rest-vec3f(7.597*turn,157.378,.55);
 let drop=o.rest-vec3f(7.723*turn,155.082,.55);
 var p=select(vec3f(drop.x,drop.z,-drop.y)/.154,vec3f(head.yz,head.x*turn)/.129,stud);
 var ray=transpose(frame)*inward;
 let start=select(10u,12u,stud);
 let step=6.2831853/f32(start);
 let radial=vec2f(cos(.5*step),sin(.5*step));
 var travel=0.;
 var trans=1.;
 for(var bounce=0;bounce<2;bounce++){
    var limit=5.;
    var outward=vec3f(0.,0.,-1.);
    // The rotating half-step splits the lower girdle facets.
    var q=vec2f(cos(.5*step),sin(.5*step));
    for(var i=0u;i<start;i++){
       let n=vec3f(q,-.91);
       let dist=(.985-dot(n,p))/max(.00001,dot(n,ray));
       if(dist>.0001&&dist<limit&&dot(n,ray)>.0001){limit=dist;outward=n;}
       let g=vec3f(q.x*radial.x-q.y*radial.y,q.y*radial.x+q.x*radial.y,-1.35);
       let b=(1.065-dot(g,p))/max(.00001,dot(g,ray));
       if(b>.0001&&b<limit&&dot(g,ray)>.0001){limit=b;outward=g;}
       q=vec2f(g.x*radial.x-g.y*radial.y,g.y*radial.x+g.x*radial.y);
    }
    if(limit>=4.9){break;}
    let unit=normalize(outward);
    travel+=limit;p+=limit*ray;
    // At low incidence some energy is lost into the backing.
    trans*=1.-.77*smoothstep(.692,.892,dot(unit,ray));
    ray=reflect(ray,unit);
    if(ray.z>.79){break;}
 }
 let leave=frame*ray;
 let spill=panelLight(leave,key,vec2f(.244,.19));
 let edge=panelLight(leave,vec3f(-.78,.592,-.248),vec2f(.102,.574));
 let fill=panelLight(leave,vec3f(.783,.271,.57),vec2f(.169,.637));
 let pathTint=exp(-vec3f(1.51,.243,.162)*min(travel,4.3));
 let ambient=.18+.55*smoothstep(-.58,.731,leave.y);
 let room=ambient+.946*fill.y+.91*edge.y+1.204*spill.y*occ;
 let source=vec3f(.879,.92,1.)*(spill.x*2.76*occ+fill.x*1.471+edge.x*1.36);
 let returned=pathTint*(room+source)*trans;
 let body=vec3f(.004,.043,.049)+vec3f(.006,.069,.078)*ambient;
 return body+mix(returned,vec3f(.034,.217,.283),soft*.882);
}
const paper=vec4f(.914,.906,.878,1.);
// A short skin fold returns pigment loss and the signed slope of
// its banks. Filter by footprint before combining the finer creases.
fn knuckleFold(y:f32,x:f32,width:f32,span:f32,px:f32)->vec2f{
  let sigma=sqrt(width*width+px*px*.52);
  let z=y/sigma;
  let relief=exp(-z*z)*(width/sigma)*(1.-smoothstep(.42*span,span,abs(x)));
  return relief*vec2f(1.,-z*width/sigma);
}
// Resolve a shallow, broken furrow and its slope in the two dominant
// directions on the back of a finger. This relief lives in the bind
// frame so it follows the skin all the way through a grasp.
fn skinFurrow(p:vec2f,axis:vec2f,seed:f32,pixel:f32)->vec3f{
 let a=dot(p,axis);
 let b=dot(p,vec2f(-axis.y,axis.x));
 let local=vec2f(a,b)+seed;
 let depth=noise(local*vec2f(12.67,4.89));
 let x=a+seed+.046*noise(local*vec2f(5.2,5.65))+.008*noise(local*27.);
 let d=(fract(x*13.53)-.5)/13.53;
 let k=knuckleFold(d,.0,.0046,1.,pixel);
 return vec3f(k.x,axis*k.y)*smoothstep(.208,.794,depth);
}
// At fingertip scale the indirect light volume covers several digits in
// one voxel. Integrate a second, shorter occlusion term over the curved
// lengths of the other fingers. Radii are graded from the same pattern
// as the finger loft. The first component tracks blocked sky and bounce,
// the second the portion of the key seen past the nearest pad.
fn digitSegment(p:vec3f,n:vec3f,l:vec3f,a:vec3f,b:vec3f,r:vec2f)->vec2f{
  let d=b-a;
  let u=clamp(dot(d,p-a)/max(.001,dot(d,d)),0.,1.);
  let v=a+u*d-p;
  let radius=mix(r.x,r.y,u);
  let inv=inverseSqrt(max(.012,dot(v,v)));
  let w=v*inv;
  let size=min(1.,inv*radius);
  let obscured=smoothstep(-.12,.91,dot(n,w)+.26*size);
  let sky=size*size*obscured;
  let key=smoothstep(-.016,.71,dot(w,l))*smoothstep(-.166,.27,size-length(cross(w,l)));
  return vec2f(sky,obscured*size*key);
}
fn fingerLight(p:vec3f,n:vec3f,l:vec3f,bone:u32,skin:bool)->vec3f{
  let right=bone>=27u;
  let palm=select(5u,27u,right);
  let signX=select(-1.,1.,right);
  let digit=select((bone-palm-1u)/3u,5u,bone==palm);
  let shell=scene.range.z;
  var occ=vec2f(0.);
  for(var i=0u;i<4u;i++){
    if(digit==i){continue;}
    let f=palm+1u+3u*i;
    let y=vec4f(72.81,72.93,73.3,74.03)[i];
    let z=5.59-f32(i)*1.96;
    let h=vec4f(7.78,8.32,7.67,6.19)[i];
    let w=vec4f(.87,.903,.839,.761)[i];
    let spread=(1.5-f32(i))*.168;
    let a=scene.bones[f]*vec4f(22.89*signX,y-.135*h,z+.37*spread,1.);
    let b=scene.bones[f]*vec4f(22.47*signX,y-.44*h,z+.83*spread,1.);
    let c=scene.bones[f+1u]*vec4f(21.51*signX,y-.75*h,z+spread,1.);
    let d=scene.bones[f+2u]*vec4f(20.8*signX,y-.908*h,z+.943*spread,1.);
    let r=w*mix(vec4f(1.043,.889,.805,.732),vec4f(1.129,1.052,1.002,.875),shell);
    let start=digitSegment(p,n,l,a.xyz,b.xyz,r.xy);
    let bend=digitSegment(p,n,l,b.xyz,c.xyz,r.yz);
    let pad=digitSegment(p,n,l,c.xyz,d.xyz,r.zw);
    occ+=max(start,max(bend,pad));
  }
  if(digit!=4u){
    let a=scene.bones[palm+13u]*vec4f(22.*signX,75.73,6.14,1.);
    let b=scene.bones[palm+13u]*vec4f(21.27*signX,73.43,7.,1.);
    let c=scene.bones[palm+14u]*vec4f(20.46*signX,71.41,7.47,1.);
    let r=vec3f(1.164,.973,.814)+shell*.113;
    occ+=max(digitSegment(p,n,l,a.xyz,b.xyz,r.xy),digitSegment(p,n,l,b.xyz,c.xyz,r.yz));
  }
  if(digit!=5u){
    let h=scene.bones[palm];
    let a=h*vec4f(22.91*signX,75.72,.373,1.);
    let b=h*vec4f(22.96*signX,75.14,5.12,1.);
    occ+=digitSegment(p,n,l,a.xyz,b.xyz,vec2f(1.384,1.388)+.196*shell);
  }
  let fill=vec3f(.076,.061,.048);
  let bleed=select(vec3f(1.),vec3f(.928,1.09,1.182),skin);
  return fill+(1.-fill)*exp2(-bleed*(1.483*occ.x+.936*occ.y));
}
// Evaluate the enamel in linear colour. The editable pose studies sample
// this same model through the measured opening between the lips.
fn dentalLight(o:Out,N:vec3f,V:vec3f,L:vec3f,oral:vec3f,illumination:f32,pores:f32,micro:vec3f,footprint:f32)->vec3f{
 let H=normalize(V+L);
 let uv=o.uv.xy;
 let pos=o.rest;
 let m=o.mat;
 let lit=max(.0,dot(N,L));
 let opening=o.gather;
 let facing=max(0.,dot(N,V));
 let h=uv.x;
 let dist=abs(pos.x);
 let upper=m==14;
 let light=opening.y;
 let diffuse=opening.x;
 let reach=smoothstep(.018,.32,opening.z);
 // Dentine supplies a warm, gently scattering core. At the edge
 // the core ends in three soft lobes behind translucent enamel.
 let seed=pos.x*5.4+pos.z*11.2;
 let channels=cos(9.21*uv.y+1.13*h+.41*sin(seed));
 let thin=1.-smoothstep(.033,.221,h+.023*channels);
 let corner=pow(abs(uv.y),5.);
 let thickness=clamp(thin+.33*corner,0.,1.);
 let ridge=exp(-sq((h-.027)/.022));
 let warm=vec3f(1.071,1.036,.969);
 let dentin=mix(warm,vec3f(.787,.882,1.012),thickness);
 let edgeTint=dentin*(1.-.048*thickness+.14*ridge+.021*thin*channels);
 let far=exp(-sq(dist/2.17));
 let between=(.564+.436*far)*(1.-.126*corner);
 let scatter=(.652+.348*facing)*(.871+.129*lit);
 let ambient=mix(vec3f(1.194,.849,.774),vec3f(1.014,1.,1.047),smoothstep(.033,.44,diffuse));
 let luster=1.+.011*channels+.019*(pores-.5);
 let body=oral*edgeTint*scatter*between*luster*(ambient*(.009+.623*diffuse+.041*exp(-sq((h-.265)/.241))*diffuse)+vec3f(1.066,1.03,.989)*(.596*light));
 // The wet surface catches narrow reflections. Keep the shape
 // of the studio lights, scattered along the growth lines.
 let gloss=pow(max(.0,dot(N,H)),49.)*.103;
 let enamel=vec2f(uv.y*3.74+.28*sin(h*11.7+seed),h*17.9);
 let twist=vec2f(noise(enamel),noise(enamel.yx+14.3))-.5;
 let detail=vec2f(noise(enamel*2.3),noise(enamel.yx*2.71+3.31))-.5;
 let scale=1.-smoothstep(.008,.06,footprint);
 let bump=twist*.038+detail*(.019*scale)+micro.xy*(.013*scale);
 let polish=normalize(N+scene.bones[2][0].xyz*bump.x+scene.bones[2][1].xyz*bump.y);
 let reflectDir=reflect(-V,polish);
 let spot=panelLight(reflectDir,L,vec2f(.157,.187));
 let bounce=panelLight(reflectDir,vec3f(.158,.191,1.),vec2f(.104,.068));
 let reflection=panelLight(reflectDir,vec3f(-.691,.018,.95),vec2f(.061,.166));
 let pearl=panelLight(reflectDir,vec3f(.562,.207,.95),vec2f(.052,.108));
 let reflected=gloss+.237*spot.x+.111*spot.y+.259*bounce.x+.148*bounce.y+
               .088*reflection.x+.108*reflection.y+.073*pearl.y;
 let film=reflected*reach*(.294+.611*facing)*(.27+.73*far)*(.448+.543*diffuse);
 var wet=(body+vec3f(film))*select(.58,1.,upper);
 if(!upper&&o.uv.z<0.){
   let glisten=pow(max(.0,dot(N,H)),21.)*(.107+.13*pores);
   wet=(oral*(.14+.214*lit+.275*smoothstep(6.17,7.61,pos.z))*(.81+.31*pores)+.111*gloss+.063*glisten)*illumination;
 }
 return wet;
}
fn shadeModel(o:Out,front:bool,outfit:bool)->vec4f{
 if(scene.stage.z==4.){return paper;}
 let V=normalize(scene.eye.xyz-o.w);var N=normalize(o.n);
 // Keep both sides of thin trims, using winding instead of a view-dependent flip.
 if(!front){N=-N;}
 let L=normalize(scene.key.xyz);let H=normalize(V+L);
 let uv=o.uv.xy;let pos=o.rest;let m=select(o.mat,1,o.mat==11);
 // Filter the reflected lobe at the pixel scale. Measure geometry
 // before adding the separately filtered textile and pore detail.
 let gradientX=dpdxFine(N);
 let gradientY=dpdyFine(N);
 let slopeEnergy=min(.041,.158*(dot(gradientX,gradientX)+dot(gradientY,gradientY)));
 let tri=cross(dpdx(o.w),dpdy(o.w));
 let surfaceRatio=clamp(length(tri)/max(1.e-12,length(cross(dpdx(pos),dpdy(pos)))),.11,3.);
 let smoothN=tri*inverseSqrt(max(1e-18,dot(tri,tri)));
 var tint=o.c;var gloss=.28;var spec=.12;var wrap=.15;var emit=0.;var ao=1.;
 let sampleP=pos.xy+pos.z*vec2f(.327,.821);
 let px=length(fwidth(sampleP));
 let footprint=max(length(dpdx(pos)),length(dpdy(pos)));
 var pores=noise(sampleP*61.);
 var micro=vec3f(pores,noise(sampleP*79.+7.),noise(sampleP*64.-3.))-.5;
 if(m==1||m==2){
   // A single planar projection compresses to a line above the eye,
   // on the earlobe and over the shoulder. Keep the grain in the
   // original tissue volume and fade only frequencies below a pixel.
   let seed=pos-vec3f(0.,154.,0.);
   let grain=vec3f(dermis(seed*61.),dermis(seed.yzx*79.+7.),dermis(seed.zxy*64.-3.));
   let coverage=1.-smoothstep(.009,.041,footprint);
   micro=(grain-.5)*(1.113*coverage);
   pores=micro.x+.5;
 }
 let cool=scene.fx.x;let bright=scene.fx.y;
 let sensor=scene.stage.z;
 var palmRubber=.0;
 let machined=m==19&&scene.range.z<.5&&(o.joint==47u||abs(o.clothWidth+1.875)<.01);
 if(sensor==3.){return strainView(o,N,V,L);}
 let cinema=scene.night.x*select(0.,1.,sensor==0.);
 let pulse=scene.night.z;
 var glint=0.;
 var diffusionMask=0.;
 let pinna=select(vec3f(0.),clamp((o.c-vec3f(.78,.506,.38))/vec3f(.184,-.468,.417),vec3f(0.),vec3f(1.)),o.mat==1&&pos.y>154.&&abs(pos.x)>5.82&&pos.z<3.);
 let cartilage=pinna.x;let recess=pinna.y;let reverse=pinna.z;
 var vermilion=0.;
 var lipGuide=vec2f(0.);
 var cheekTone=0.;
 let duvdx=dpdx(uv);let duvdy=dpdy(uv);
 let knotFlow=dpdx(o.w)*duvdy.x-dpdy(o.w)*duvdx.x;
 let seamFlow=dpdx(o.w)*duvdy.y-dpdy(o.w)*duvdx.y;
 let orient=sign(duvdx.x*duvdy.y-duvdx.y*duvdy.x);
 if(!outfit&&(m==28||m==29)&&sensor==0.){
   let stone=m==29;
   let flat=select(-smoothN,smoothN,dot(smoothN,N)>0.);
   let broaden=smoothstep(.019,.109,footprint);
   let F=normalize(mix(N,flat,select(.043,.937-.614*broaden,stone))+.01*micro);
   let R=reflect(-V,F);
   let facing=clamp(dot(F,V),0.,1.);
   let keyLight=panelLight(R,L,vec2f(.421,.297));
   let left=panelLight(R,vec3f(-.88,.37,-.17),vec2f(.128,.653));
   let right=panelLight(R,vec3f(.926,.182,.258),vec2f(.085,.731));
   let flag=panelLight(R,vec3f(.066,.969,.19),vec2f(.68,.074));
   let direct=mix(vec3f(1.16,.951,.769),vec3f(.648,.853,1.13),cool);
   let rim=mix(vec3f(.796,.884,1.),vec3f(.511,.702,.961),cinema);
   let fill=mix(vec3f(1.12,.884,.66),vec3f(1.43,.712,.311),cinema);
   let sun=.168+.832*shadow(o.w,F);
   let box=.61*keyLight.x+keyLight.y*(.373+.25*broaden);
   let horizon=smoothstep(-.09,.21,R.y);
   let edge=smoothstep(.71,.95,R.y);
   let ground=mix(vec3f(.361,.19,.113),vec3f(.046,.039,.032),smoothstep(-.82,-.062,R.y));
   let indirect=mix(ground,vec3f(.438,.465,.517)*(.28+.72*edge),horizon);
   let reflection=direct*(3.41*box*sun+.23*max(R.y,0.))+
     rim*(1.854*right.x+.51*right.y)+fill*(2.19*left.x+.28*left.y)+flag.y*.98;
   let polish=mix(.054,.183,broaden);
   let tinting=pow(tint,vec3f(1.73));
   let grazing=pow(1.-facing,4.7);
   let alloy=mix(tinting,vec3f(1.),grazing);
   var shade=(indirect+reflection+polish+vec3f(.015,.008,.003))*alloy;
   if(stone){
     // Refracted view of the dark seat and an internal return through
     // the pavilion. Real facets rotate with the pendant.
     let T=refract(-V,F,.637);
     let glass=.058+.874*grazing;
     let returnRay=stoneReturn(o,T,L,broaden,sun);
     shade=mix(returnRay,reflection+indirect,glass)+tint*.073*sun;
   }
   return finish(shade*bright,o.pos.xy);
 }
 if(!outfit&&m==5 && sensor==0.){
   let brow=smoothstep(161.64,162.22,pos.y);
   let sheen=.0026*pow(max(0.,dot(N,H)),5.);
   let filament=tint*tint*(.59+.42*max(.0,dot(N,L)))*select(1.25,2.92,o.uv.z<0.);
   return finish((filament+sheen)*(.74+.613*brow)*bright,o.pos.xy);
 }
 if(!outfit&&m==3 && sensor==0.){
   let T=normalize(knotFlow+vec3f(1e-7));
   let l=abs(dot(T,H));
   let kd=.32+.56*abs(dot(N,L));
   let specular=.021*exp(-43.*sq(l-.076));
   let shadowTone=.411+.589*shadow(o.w,N);
   return finish((vec3f(.016,.0078,.0056)*(.39+tint*6.)*kd+vec3f(1.,.84,.72)*specular)*shadowTone*bright,o.pos.xy);
 }
 if(!outfit&&m==30 && sensor==0.){
   let T=normalize(knotFlow+vec3f(.0000001));
   let u=uv.x;let v=uv.y;
   let wav=.671*sin(181.*u+9.*v)+.462*cos(328.*u-5.*v);
   let id=3890.*u+2.36*wav+.262*cos(41.*v+331.*u);
   let rake=smoothstep(.471,.567,abs(2.*u-1.))*(1.-smoothstep(.769,.873,abs(2.*u-1.)));
   let turn=noise(vec2f(id*.027,3.57*v));
   let hush=rake*(.007+.059*noise(vec2f(id*.531,1.964*v))+.028*turn);
   if(v<.006+.014*noise(vec2f(id*.27,v*3.))+.0021*sin(758.*u)+hush){discard;}
   let tuft=noise(vec2f(id*.0121,v*3.52));
   let grain=noise(vec2f(id,v*8.6));
   let stria=noise(vec2f(id*.162,v*3.56));
   let h=dot(T,H)+.282*(tuft-.48)+.094*(stria-.5)+.089*(grain-.5);
   let glint=.071*exp(-61.*sq(h-.078))+.031*exp(-37.*sq(h+.153));
   let fill=.26+.74*max(0.,dot(N,L))*(.21+.79*shadow(o.w,N));
   let c=vec3f(.021,.0097,.0061)*(.615+.47*stria+.281*tuft);
   let thread=.172+1.18*grain+.432*tuft;
   return finish((c*(.32+.81*fill)+glint*fill*vec3f(.88,.814,.75))*thread*bright,o.pos.xy);
 }
 if(!outfit&&m==24 && sensor==0.){
   let fiber=uv.x*943.+sin(uv.y*11.+uv.x*107.)*2.;
   let T=normalize(knotFlow+vec3f(1e-8));
   let k=noise(vec2f(fiber*.037,uv.y*2.34));
   let grain=noise(vec2f(fiber,uv.y*5.));
   let specular=.073*exp(-37.*sq(dot(T,H)-.067+.168*(k-.5)));
   let fill=.406+.71*max(0.,dot(N,L))*(.23+.77*shadow(o.w,N));
   let fiberColor=vec3f(.016,.0079,.0047)*(.77+.61*k);
   return finish((fiberColor+specular*vec3f(.95,.83,.73))*fill*(.47+grain)*bright,o.pos.xy);
 }
 if(!outfit&&(m==22||m==23) && sensor==0.){
   // The cap and the root layer share a strand coordinate in bind space.
   // Its level curves start at the part and turn back over the ear.
   let part=-1.84+.16*(7.6-pos.z)+.067*sin(pos.z*1.23)+.012*cos(pos.z*6.41);
   let along=abs(pos.x-part);
   let y=pos.y-160.6;
   let z=pos.z+.48+.034*along*along;
   let theta=atan2(z,max(.08,y));
   let root=mix(.41,-.87,smoothstep(-2.3,6.,pos.z));
   let rake=along/(1.+along);
   let wave=.58*sin(2.61*pos.z+.55*along)+.42*cos(4.28*theta+.36*along);
   let course=theta+.033*rake*(root+.59*wave)+.007*sin(15.*theta+.83*along);
   // Flow over the crown radiates from the end of the part. Work
   // in skull space so motion or a change of light cannot move the roots.
   let by=pos.y-162.59;
   let bz=pos.z+1.14;
   let arc=atan2(-bz,max(.024,by));
   let slope=11.*(arc-.12);
   let turn=length(vec2f(pos.x-.083+.127*wave,.304))+1.06;
   let fan=atan2(slope,turn);
   let whorl=smoothstep(1.47,4.52,-pos.z+.38*wave)*smoothstep(158.,167.,pos.y);
   let strandId=course*648.+1.2*sin(theta*49.+along*.76);
   let arcId=fan*478.+2.67*sin(.9*along+fan*13.)+.84*wave;
   let gradient=vec3f(.068*(pos.x+.82)*y,-z,y);
   let back=vec3f(slope*(pos.x-.083+.127*wave)/(turn-1.06),11.*turn*vec2f(-bz,by)/max(.01,by*by+bz*bz));
   let local=mix(normalize(gradient+vec3f(1.e-5)),normalize(back+vec3f(1.e-5)),whorl);
   let direction=mat3x3f(scene.bones[2][0].xyz,scene.bones[2][1].xyz,scene.bones[2][2].xyz)*local;
   let T=normalize(cross(N,direction)+vec3f(.00001));
   let run=length(vec2f(slope,turn));
   let fine=mix(noise(vec2f(strandId,along*.42)),noise(vec2f(arcId,run*.39)),whorl);
   let lock=mix(noise(vec2f(strandId*.049,along*.25)),noise(vec2f(.042*arcId,run*.219)),whorl);
   let fibres=mix(noise(vec2f(strandId*.113+.71,along*.531)),noise(vec2f(.143*arcId,run*.43)),whorl);
   let h=dot(T,H)+.183*(lock-.48)+.096*(fine-.5)+.081*(fibres-.526);
   let sheen=.023*exp(-41.*sq(h-.071))+.0132*exp(-27.*sq(h+.114));
   let tone=vec3f(.017,.008,.005)*(.341+.843*lock+.138*fibres);
   let brightSide=.23+.77*max(0.,dot(N,L));
   let strand=(.18+1.51*fine)*(.57+.66*lock);
   let scalpFade=smoothstep(-3.16,.964,pos.z+.32*wave)*smoothstep(166.7,169.,pos.y);
   let hairs=noise(vec2f(pos.z*22.,pos.x*19.));
   let cleft=abs(pos.x-part+.039*wave+.025*sin(pos.z*3.68)+.025*sin(pos.z*6.46+.31));
   let skinLine=(1.-smoothstep(.003,.173+.244*lock,cleft+.161*(hairs-.387)))*scalpFade;
   if(m==23){
     if(scene.key.w<0.){discard;}
     let trim=smoothstep(5.5,6.9,abs(pos.x))*(1.-smoothstep(162.5,166.6,pos.y));
     let edge=.014+.083*noise(vec2f(pos.z*21.+pos.y*7.,pos.y*1.7))+.018*fine;
     if(uv.y<edge*trim){discard;}
   }
   if(m==22&&pos.y<161.8+(.54+fine)*smoothstep(-7.,-1.8,pos.z)&&abs(pos.x)>6.13){discard;}
   let rootColor=(tone*(.31+brightSide)+vec3f(.83,.729,.664)*sheen*brightSide)*strand;
   return finish(mix(rootColor,vec3f(.223,.136,.094)*(.439+.229*fine+.144*hairs),skinLine)*bright,o.pos.xy);
 }
 if(!outfit&&m==10){
  let arcs=opening(abs(uv.x-639.),pos.x);
  if(uv.y<arcs.x+.19 || uv.y>arcs.y-.06){discard;}
  if(sensor==0.){
    let pixelWidth=max(.00005,dot(scene.eye.xyz-o.w,scene.forward.xyz)/focusPixels());
    return vec4f(finish(ocular(o,V,L,pixelWidth)*bright,o.pos.xy).rgb,.073);
  }
 }
 if(m==1 || m==2){
 wrap=.42;spec=.109;gloss=.371;diffusionMask=.44;
 N=normalize(N+micro*.057);
 let p=uv*1254.;
 if(!outfit&&m==1){
 let x=abs(p.x-639.);let y=p.y;
 let side=sign(p.x-639.);
 let arcs=lidArcs(x,side);
 let aperture=opening(x,pos.x);
 let upper=arcs.x;
 let lower=aperture.y;
 let blink=eyelid(pos.x);
 let top=aperture.x;
 let t=lidU(x);
 var eyeball=0.;
 var lidCover=0.;
 // Limit every portrait tap, not just the visible colour. In
 // particular, a pore normal and the low-frequency correction were
 // still reading the ends of the old lashes through the cheek.
 let fromBrow=513.9+61.*exp(-sq((x-88.)/53.))+14.*exp(-sq((x-315.)/35.));
 // Follow the outer tips of the photographed lashes, in the rest
 // chart. This boundary has to stay put when the animated lid moves.
 let toCheek=646.8-35.*exp(-sq((x-314.)/58.))-21.*exp(-sq((x-90.)/41.))
             +2.6*exp(-sq((x-216.)/30.))-1.9*side;
 let sideDistance=max(91.-x,x-308.);
 let orbitalDistance=max(sideDistance,max(fromBrow-y,y-toCheek));
 tint=skinMap(p);
 if(orbitalDistance<34.){
   let edge=smoothstep(89.,116.,x)*(1.-smoothstep(271.,289.,x));
   let sideBlend=1.-smoothstep(0.,28.,sideDistance);
   let delta=y-top;
   let line=palpebralLine(x,pos.x,aperture);
   let crease=line.x;
   let fold=(y-crease)+.83*(noise(p*.237)-.5);
   // The portrait contains eyelashes above AND below the opening.
   // Exclude all of them, including the tips near the temple. Fade
   // below the brows, then meet the original freckles at the cheek.
   let lift=(top-upper)*smoothstep(upper-52.,top,y);
   let poreUV=vec2f(p.x+side*(35.+4.58*line.z),y+191.-.52*lift);
   let grain=clamp(skinMap(poreUV)-vec3f(.727,.533,.427),vec3f(-.089),vec3f(.074));
   let temple=smoothstep(249.,329.,x);
   let lowZone=smoothstep(91.,135.,x)*(1.-smoothstep(203.,290.,x));
   let orbital=mix(vec3f(.694,.488,.399),vec3f(.628,.396,.321),smoothstep(.18,.94,t));
   let rose=mix(vec3f(.723,.501,.413),vec3f(.605,.377,.311),smoothstep(.38,.94,t));
   let blush=mix(orbital,rose,smoothstep(-2.,14.,fold));
   let striae=noise(vec2f(x*.385+y*.048,fold*.142)+grain.rg*3.)-.5;
   let warm=blush+grain*.329+.053*(pores-.5)+.024*striae;
   // Keep the pigment change narrower than the turn of the surface.
   // Both use the same moving crease, including in profile.
   let shade=1.-line.y*(.102*exp(-sq(fold/2.66))
                +.061*exp(-sq((fold+1.63)/6.55))
                -.018*exp(-sq((fold-6.68)/4.35)))
                -.127*exp(-sq((delta+1.66)/13.2));
   let dark=vec3f(.117,.074,.059);
   let border=(.875-.123*blink)*smoothstep(-8.4-2.11*t,-1.8,delta)*(1.-smoothstep(.33,3.71,delta));
   let lowerD=y-lower;
   let luster=exp(-sq((delta+12.4)/8.14))*exp(-sq((t-.403)/.282))*edge*(.271+.376*pores);
   let margin=exp(-sq((lowerD+1.03)/3.759));
   // Occlusion belongs just under the lashes. The sloping skin
   // below them already receives the moving key and fill lights.
   let shadeLow=exp(-sq((lowerD-8.1)/10.8));
   let lowTone=mix(vec3f(.709,.509,.434),vec3f(.693,.481,.397),lowZone);
   let follicle=pow(noise(vec2f(.531*x,lowerD*.233)+1.73),1.57)*exp(-sq((lowerD-6.74)/2.37));
   let under=mix(lowTone,vec3f(.383,.199,.188),.444*margin+.213*follicle)
              -.017*exp(-sq((lowerD-7.42)/7.21))+.024*exp(-sq((lowerD-4.17)/2.88))+.033*(pores-.5)+.329*grain;
   let bag=smoothstep(.36,.99,t)*smoothstep(-32.,-11.,delta);
   let topSkin=mix(warm*shade*(1.-.056*bag)+.031*luster,dark,border*edge);
   let corner=.643*exp(-sq((x-277.)/19.6)-sq((y-585.63-1.65*side+.261*(x-277.))/4.02));
   let bed=mix(topSkin,under,smoothstep(.62,2.98,delta));
   let contact=textureSampleLevel(eyeDetail,samp,lidMap(x,y,side),0.).gb;
   let rootFade=(1.-smoothstep(.009,.037,dot(scene.eye.xyz-o.w,scene.forward.xyz)/focusPixels()))*edge;
   let follicleLine=exp(-sq((delta+5.61)/4.91))*(1.-contact.x)*rootFade;
   let hairBed=mix(bed,dark,(1.-contact.x)*rootFade)+.091*(1.-contact.y)*rootFade-.043*follicleLine;
   let inner=mix(hairBed,dark,corner);
   let socketTone=mix(vec3f(.688,.496,.415),vec3f(.726,.538,.446),smoothstep(575.,663.,y));
   let mantle=socketTone+.041*(pores-.5)+.55*grain;
   let edgeTone=max(temple,1.-smoothstep(86.,113.,x));
   let blendOut=max(smoothstep(14.,48.,lowerD),max(edgeTone,1.-smoothstep(-30.,-6.,fold)));
   let inside=mix(inner,mantle,blendOut);
   let nearEdge=smoothstep(fromBrow-16.,fromBrow,y)*(1.-smoothstep(toCheek,toCheek+33.,y));
   lidCover=sideBlend*nearEdge;
   tint=mix(tint,inside,lidCover);
   ao*=1.-.112*line.y*exp(-sq(fold/5.6))-.028*edge*shadeLow;
   // Fine lines lie across the lid. They spread as the upper lid
   // unfolds. Let the texture rotate with the skull, and let the key
   // find the relief of the lines independently of the pigment.
   let fineMask=(1.-smoothstep(.012,.045,footprint))*lidCover;
   let lowerAt=smoothstep(-3.,2.,lowerD);
   let rimU=exp(-sq((delta+13.71)/12.1));
   let rimL=exp(-sq((lowerD-11.6)/14.9));
   let plate=edge*(.84*rimU+.72*rimL);
   let wv=noise(vec2f(p.x*.044,y*.118))-.48;
   let latitude=mix(fold+.21*delta,lowerD,lowerAt);
   let stratum=latitude+1.78*wv+.49*sin(x*.27+y*.063);
   let reliefFine=noise(vec2f(x*.089,stratum*.696))-.5;
   let crossFine=noise(vec2f(x*.51+latitude*.091,y*.146)+2.1*wv)-.5;
   let seed=pos-vec3f(0.,161.,0.);
   let fibrous=dermis(vec3f(seed.xy*23.86,seed.z*16.59))-.5;
   let pore=dermis(seed*31.36)-.49;
   let pin=smoothstep(.235,.379,pore);
   let dots=pow(max(0.,1.9*fibrous),2.);
   let sheen=fineMask*(plate+.064)*(.044*reliefFine+.026*crossFine-.041*pin+.037*dots+.038*fibrous);
   tint+=sheen*vec3f(.883,1.,1.091);
   let headUp=scene.bones[2][1].xyz;
   let headAcross=side*scene.bones[2][0].xyz;
   let wrinkleN=headUp*(reliefFine+.262*pore)+headAcross*(crossFine+.32*wv);
   N=normalize(N+fineMask*((.068+.034*plate)*micro+plate*.122*wrinkleN));
   let shine=(.65+.67*dots+.83*reliefFine+.184*pores);
   gloss+=.043*plate-.038*rimL*edge;
   spec+=(.108*plate-.028*rimL*edge)*shine;
   // Narrow travelling glints on the curved wet shelf between the
   // lower lashes and the globe. The existing deeper glints live on
   // the opposing concave side of the same meniscus.
   let rimLight=edge*smoothstep(1.5,8.,delta);
   // The convex ledge catches a broken hairline reflection just
   // outside the concave tear film. It rises towards either corner.
   let lipH=lowerD+1.83+.66*arcs.z-.45*wv-.32*crossFine;
   let sheenWidth=.634+.83*smoothstep(.002,.014,footprint);
   let streak=exp(-sq(lipH/sheenWidth))*rimLight;
   let traces=exp(-sq((lowerD-4.78+.449*wv)/7.63))*rimLight;
   let velvet=pow(noise(vec2f(.33*x+.032*y,.243*lowerD)+grain.rg*2.57),2.);
   tint+=traces*(.105*velvet-.054+.02*wv)*vec3f(.81,1.,1.08);
   let moist=exp(-sq((lowerD-.12)/3.73))*rimLight;
   let breakUp=noise(vec2f(x*.228+side*17.,lipH*.214));
   let axis=normalize(headAcross+.225*headUp*(t-.47)+scene.bones[2][2].xyz*(.55-1.17*t));
   let litRim=exp(-sq(dot(axis,H)/.159));
   let dew=.179+.627*breakUp+.508*pow(max(.0,pore+.51),2.);
   let glisten=(.269*streak+.086*moist)*dew*(.428+1.21*litRim);
   let surfaceWet=1.-smoothstep(0.,1.,scene.range.w);
   glint+=surfaceWet*glisten;
   tint+=moist*vec3f(.059,.082,.08)*(.617+.69*breakUp);
   let liftUnder=(.018*exp(-sq((lowerD-14.)/7.94))-.017*exp(-sq((lowerD-24.)/5.58)));
   let cheekRise=smoothstep(0.,1.,max(0.,scene.pose.w));
   tint+=liftUnder*edge*cheekRise*(.28+arcs.z);
   let end=x-277.;
   let laughLines=exp(-sq((end-26.)/17.))*smoothstep(0.,16.,end);
   tint-=laughLines*cheekRise*(.045*exp(-sq((y-591.-end*.48)/2.76))+.027*exp(-sq((y-579.+end*.103)/2.41)));
   let gel=exp(-sq((delta+.612)/2.99))*edge*smoothstep(101.,147.,x);
   tint=mix(tint,dark,max(gel*.809,.57*edge*smoothstep(99.,134.,x)*exp(-sq((delta-1.12)/3.67))));
   tint*=1.-.269*exp(-sq((x-102.)/12.)-sq((delta-1.)/6.13));
   let wet=smoothstep(2.,11.,delta)*exp(-sq((lowerD+.94)/3.377))*edge;
   let water=exp(-sq((lowerD+1.81)/2.611))*smoothstep(3.,13.,delta)*edge;
   tint=mix(tint,vec3f(.69,.376,.336)+.05*grain,.68*water);
   tint*=1.-.127*edge*exp(-sq((lowerD+4.22)/1.32))*smoothstep(2.,14.,delta);
   spec+=.259*wet;gloss+=.297*wet;
   tint+=.031*wet*(.31+pores);
   // Continue the tear lake into the rounded nasal skin, following the
   // live lower margin all the way through a blink.
   let angle=smoothstep(86.,98.,x)*(1.-smoothstep(115.,147.,x));
   let tailD=exp(-sq((lowerD+.07)/2.18));
   let shell=exp(-sq((lowerD-.42)/5.12));
   let foldUnder=smoothstep(.3,6.7,delta);
   let tuck=angle*foldUnder;
   tint=mix(tint,vec3f(.546,.284,.233)+.094*grain, .54*tuck*shell);
   tint-=tuck*.083*tailD;
   tint*=1.-.147*angle*exp(-sq((delta+.44)/3.51));
   glint+=surfaceWet*tuck*tailD*(.017+.094*breakUp)*(.234+litRim);
   eyeball=smoothstep(0.,4.,delta)*(1.-smoothstep(lower-2.,lower+2.,y))*edge;
 }
 // End the projection before the scan's hair, ears and background turn
 // into vertical streaks. Carry a second band of pore detail around the jaw.
 let frontWeight=smoothstep(.215,.652,o.uv.z);
 let fade=frontWeight*smoothstep(0.,26.,y)*(1.-smoothstep(1153.,1251.,y));
 let hairzone=1.-smoothstep(48.+.093*x,158.+.49*x,y);
 let temple=smoothstep(1.05,1.48,abs(atan2(pos.x,pos.z+.45)))*(1.-smoothstep(470.,566.,y));
 let grainUV=vec2f(pos.z-.29*abs(pos.x),pos.y+.16*pos.z);
 let flatGrain=noise(grainUV*13.)-.5+.54*(noise(grainUV*27.)-.5);
 // A cylindrical fold turns through a silhouette twice. Sample the
 // actual thickness of the cartilage to keep grain isotropic there.
 let grainPos=pos-vec3f(0.,159.,0.);
 let roundGrain=dermis(grainPos*12.74)-.5+.65*(dermis(grainPos.yzx*27.34+6.021)-.5);
 let grain=mix(flatGrain,roundGrain,smoothstep(.02,.347,cartilage));
 let other=mix(vec3f(.784,.561,.448)+.041*grain,vec3f(.123,.079,.066),max(hairzone,temple));
 let faceFeatures=max(exp(-sq((y-581.)/64.)-sq((x-193.)/113.)),exp(-sq((y-1018.)/80.)-sq(x/142.)));
 let nose=exp(-sq((y-845.)/37.)-sq(x/83.));
 let nostril=exp(-sq((y-854.+.18*(x-52.))/9.3)-sq((x-52.)/18.6))*frontWeight;
 ao*=1.-.612*nostril;
 let browMask=exp(-sq((y-468.+.171*(x-160.))/58.)-sq((x-198.)/138.));
 // Separate broad baked illumination from freckles and fine skin pigment.
 // Protect the facial landmarks from the low-frequency correction.
 let landmarks=max(max(faceFeatures,browMask),nose);
 let clean=(1.-smoothstep(.087,.51,landmarks))*smoothstep(290.,387.,y)*smoothstep(24.,49.,orbitalDistance);
 let coarse=.25*(skinMap(p+vec2f(17.,6.))+skinMap(p-vec2f(17.,6.))+
                 skinMap(p+vec2f(-6.,17.))+skinMap(p-vec2f(-6.,17.)));
 let luma=vec3f(.28,.58,.14);
 let correction=clamp(.608-dot(coarse,luma),-.062,.085);
 let washed=tint+clean*(.59*correction+.061*(vec3f(.779,.563,.446)-coarse));
 tint=mix(other,washed,fade);
 // Use the scan's very fine contrast as shallow relief. Rotate it with
 // the skull so side lighting rakes across the same pores during a turn.
 let headFrame=mat3x3f(scene.bones[2][0].xyz,scene.bones[2][1].xyz,scene.bones[2][2].xyz);
 let grad=vec2f(skinMap(p-vec2f(1.,0.)).g-skinMap(p+vec2f(1.,0.)).g,
                skinMap(p+vec2f(0.,1.)).g-skinMap(p-vec2f(0.,1.)).g);
 let sourcePores=max(clean,smoothstep(4.,26.,y-toCheek)*smoothstep(52.,118.,x)*(1.-smoothstep(300.,398.,x))*(1.-smoothstep(681.,763.,y)));
 let relief=clamp(grad,vec2f(-.092),vec2f(.092))*sourcePores*fade*(1.-smoothstep(.023,.074,px));
 N=normalize(N+headFrame*vec3f(relief*.49,0.));
 spec*=1.-.75*nostril-.53*browMask;
 gloss+=.27*eyeball;spec+=.039*eyeball;
 let seam=1011.5-3.1*exp(-sq((x-48.)/21.))+5.2*exp(-sq((x-117.)/35.))+1.1*exp(-sq((x-136.)/15.));
 let spanLip=pow(max(0.,1.-sq(x/154.)),.68);
 let thickness=mix(49.+14.*exp(-sq((x-47.)/28.)),76.,smoothstep(seam-5.,seam+8.,y));
 var lip=(1.-smoothstep(.75,1.067,abs(y-seam)/max(3.,spanLip*thickness)))*(1.-smoothstep(133.,162.,x))*frontWeight;
 let shaped=scene.lipBorder[0].w>.5;
 let trace=scene.lipBorder[2].w>.5;
 var roll=0.;
 if(shaped){lip=0.;}
 if((trace||shaped)&&x<156.&&y>925.&&y<1119.){
   // The same two-texel intervals define the mesh, surface and optional
   // trace. The trace follows the portrait while the lips deform.
   let f=(p.x-639.)*.5+80.;
   let i=u32(f);
   let b0=scene.lipBorder[i].xyz;
   let b1=scene.lipBorder[i+1u].xyz;
   let bounds=mix(b0,b1,fract(f));
   let inside=min(y-bounds.x,bounds.y-y)/6.2;
   if(shaped){
     let edge=(1.-smoothstep(135.,156.,x))*frontWeight;
     lip=smoothstep(-.71,1.02,inside)*edge;
     roll=exp(-sq((inside-.022)/.568))*edge*(1.-smoothstep(bounds.x+1.,bounds.z,y));
   }
   if(trace&&frontWeight>.01){
     let index=select(0u,1u,y>(bounds.x+bounds.y)*.5);
     let gradEdge=vec2f((b0[index]-b1[index])*.5,1.);
     let pixel=length(vec2f(dot(gradEdge,duvdx),dot(gradEdge,duvdy)))*1254.;
     let distance=abs(inside)*6.2/max(.163,pixel);
     lipGuide=vec2f(1.-smoothstep(.71,1.68,distance),1.-smoothstep(1.35,2.3,distance))*frontWeight;
   }
 }
 vermilion=lip*(1.-.86*exp(-sq((y-seam)/5.3)));
 let furrows=noise(vec2f(uv.x*283.+.55*sin(y*.077),uv.y*29.))-.5;
 let wrinkle=noise(vec2f(uv.x*1344.+1.6*furrows,uv.y*84.))-.5;
 let seal=exp(-sq((y-seam)/5.2))*lip;
 let moisture=.411+.589*exp(-sq((y-seam-31.)/31.));
 let cornerOcclusion=exp(-sq((x-144.)/19.)-sq((y-seam)/12.))*frontWeight;
 let part=smileArc(max(.0,scene.pose.w),scene.facePose.x);
 ao*=1.-(.52-.276*part)*seal-.226*cornerOcclusion;
 tint=mix(tint,tint*vec3f(1.015,.963,1.033)+vec3f(.011,.018,.027),lip*select(1.,.83,shaped));
 if(shaped){
   // A broad grazing highlight over the raised rim. Its weight
   // comes from the same skin variance as the neighbouring pores.
   let reliefSample=clamp(dot(grad,vec2f(.69,.445)),-.134,.134);
   spec+=roll*(.164+reliefSample*.215);
   let wet=smoothstep(seam+1.,seam+28.,y);
   gloss+=mix(.143,.229,wet)*lip-.071*roll;
   spec=(spec*(1.-.61*lip)+.052*roll+lip*moisture*(.165+.133*wrinkle))*(1.-.92*seal);
   N=normalize(N+headFrame*vec3f(wrinkle*.049+furrows*.058,.018*furrows,.012*wrinkle)*lip);
 }else{
   gloss+=.251*lip;spec=(spec+lip*moisture*(.192+.178*wrinkle))*(1.-.92*seal);
   N=normalize(N+headFrame*vec3f(wrinkle*.114+furrows*.112,.039*furrows,.018*wrinkle)*lip);
 }
 let eyeDetail=exp(-sq((y-579.)/63.)-sq((x-190.)/118.));
 diffusionMask*=1.-.91*max(eyeDetail,max(browMask*.71,eyeball));
 diffusionMask*=1.-.52*lip;
 let furrow=scene.facePose.z*exp(-sq((y-453.)/35.));
 tint*=1.-furrow*(.076*exp(-sq((x-30.+.18*(y-446.))/6.))+.049*exp(-sq((x-47.)/6.)));
 let outerCorner=exp(-sq((x-296.)/35.));
 let lines=exp(-sq((y-597.-.333*(x-277.))/3.5))+exp(-sq((y-589.+.122*(x-277.))/3.5));
 tint*=1.-.085*outerCorner*lines*max(0.,scene.pose.w+scene.facePose.y*.54);
 let laugh=exp(-sq((y-946.)/111.)-sq((x-138.-.382*(y-928.)+.00172*sq(y-925.))/13.));
 tint*=1.-.052*max(0.,scene.pose.w)*laugh;
 tint*=1.-.092*max(0.,scene.pose.w)*exp(-sq((x-155.)/19.)-sq((y-1012.)/21.));
 let warmth=exp(-sq((y-751.)/118.)-sq((x-243.)/139.));
 cheekTone=warmth;
 tint*=vec3f(1.,1.-warmth*.051,1.-warmth*.046);
 // Upper cheek. Keep the half-tone beneath the lid but let its
 // pore pattern, pigment and circulation cross the old mask.
 if(x>43.&&x<399.&&y>575.&&y<826.){
   let h=y-arcs.y;
   let q=p+vec2f(33.,18.);
   let grain=noise(q*.173)-.5;
   let cloud=noise(q*.047)-.5;
   let lace=noise(q*.024+grain*.119)-.5;
   let ripple=noise(q*.369+3.82)-.5;
   let drift=16.*cloud+6.*grain+23.*lace;
   // The projected cheek still carries part of the photograph's
   // shadow. Fade it across the lower rim without lifting the lashes.
   // Recover the fine skin pattern from clean cheek just below it.
   // The samples stay in the head chart as the lids move.
   let nasal=exp(-sq((x-111.)/38.));
   let h0=h+.48*drift+nasal*8.4;
   let support=smoothstep(6.,33.,h0)*(1.-smoothstep(41.,94.,h0));
   let extent=smoothstep(47.,103.,x)*(1.-smoothstep(263.,344.,x));
   let cover=support*extent*fade*smoothstep(3.1,10.4,y-lower);
   let tap=vec2f(1278.-p.x+(.19*(y-652.)-13.)*side,p.y+103.-.16*(x-199.));
   let centre=skinMap(tap);
   let bed=.25*(skinMap(tap+vec2f(8.,2.))+skinMap(tap-vec2f(8.,2.))
              +skinMap(tap+vec2f(-2.,8.))+skinMap(tap-vec2f(-2.,8.)));
   let variation=clamp(centre-bed,vec3f(-.089),vec3f(.059));
   let levelOfDetail=1.-smoothstep(.022,.08,footprint);
   let microTone=mix(vec3f(dot(variation,luma)),variation,.57);
   tint+=cover*(vec3f(.051,.052,.044)+.026*nasal+.632*microTone*levelOfDetail);
   let start=smoothstep(2.,55.,h+drift);
   let level=exp(-sq((h-72.-16.*exp(-sq((x-142.)/47.)))/73.)-sq((x-224.)/159.));
   let zone=level*start*smoothstep(48.,114.,x)*(1.-smoothstep(301.,395.,x))
                     *(1.-smoothstep(757.,822.,y))*fade;
   let pulse=smoothstep(.01,1.,max(0.,scene.pose.w));
   let flush=zone*(.911+.799*lace+.57*cloud+.196*grain+.084*pulse);
   let u=q+vec2f(cloud*.81+grain*.95,lace*1.01+ripple*.48);
   let a=fleck(mat2x2f(.049,.023,-.022,.046)*u,grain+.47*ripple,1.);
   let b=fleck(mat2x2f(.048,.089,-.083,.042)*u,ripple+.29*grain,1.15);
   let spots=zone*(a+.49*b)*(.68+.658*noise(q*.056-4.))*(1.-smoothstep(.024,.097,footprint));
   let strength=1.000;
   tint*=1.-strength*(vec3f(.14,.183,.186)*spots+vec3f(.011,.073,.057)*flush);
   tint+=strength*zone*(.023*grain+.016*ripple+.013*cloud);
   cheekTone+=.29*flush*strength;
 }
 ao*=1.-.093*smoothstep(332.,428.,x)*smoothstep(410.,600.,y);
 // The throat and the jaw share the lower facial chart. Anchor the
 // soft occlusion to the space under the chin, well behind the point,
 // instead of darkening a band of texture coordinates on the jaw.
 let under=smoothstep(147.16,149.93,pos.y)*(1.-smoothstep(150.49,152.92,pos.y));
 let chinPocket=exp(-sq((pos.z-3.338)/2.424)-sq(pos.x/3.569));
 ao*=1.-.133*chinPocket*under;
 let throat=smoothstep(1261.,1421.,y);
 ao*=1.-.049*throat;
 tint=mix(tint,vec3f(.786,.533,.425)+.036*grain,.79*throat);
 tint*=1.-.079*throat*(1.-smoothstep(146.74,149.16,pos.y));
 // The rim and the cheek are parts of one surface. Their colour,
 // pore field, diffusion and occlusion share the same coordinates.
 let flush=dermis(pos*1.75+vec3f(9.72,2.,.76));
 let heat=vec3f(.823,.485,.395)+.061*grain+.053*(pores-.5)+vec3f(.119,-.073,-.076)*(flush-.49);
 let seat=exp(-sq(length(pos.zy-vec2f(.55,157.378))/.233))*smoothstep(7.15,7.39,abs(pos.x));
 tint=mix(tint,heat,cartilage*.72);
 tint*=max(vec3f(.16),vec3f(1.)-recess*vec3f(.55,.92,1.026));
 ao*=1.-.424*recess-.243*reverse;
 ao*=1.-.515*seat;
 tint*=1.-.16*seat;
 if(cartilage>.001){
   // Fine vessels branch near the thin outer edge. Keep the
   // vessels under the skin and the specular layer above them.
   let q=pos-vec3f(0.,159.34,.042);
   let side=sign(pos.x);
   let polar=vec2f((q.z+.157*q.y)/1.57,q.y/2.27);
   let band=length(polar);
   let across=atan2(polar.y,-polar.x);
   let base=dermis(q*4.82+vec3f(4.41,2.93,6.261))-.5;
   let branches=dermis(q*11.42+vec3f(1.14,6.166,8.13))-.5;
   let wave=.146*sin(2.94*across+side*.737)+.033*sin(across*11.743)+.049*base+.014*branches;
   let local=smoothstep(.33,.747,flush+.116*grain);
   let trunk=exp(-sq((band-.717-wave)/.019))*local;
   let split=exp(-sq((band-.781-.814*wave-.293*(across-.511))/.013))*smoothstep(-.342,.611,across);
   let thread=exp(-sq((base+.114*branches)/.074))*(.081+.57*local);
   let warm=trunk+.47*split+.44*thread;
   let coverage=1.-smoothstep(.01,.04,footprint);
   let pock=dermis(q*41.713+vec3f(2.,3.1,7.4));
   let marks=smoothstep(.598,.874,pock+.28*grain+.164*base);
   let spots=smoothstep(.803,.948,base+.55+.097*branches+.16*grain)*smoothstep(.59,.92,pores+.169*branches);
   let color=vec3f(.018,-.083,-.052)*warm+.056*base+vec3f(.017,-.028,-.025)*branches;
   tint*=vec3f(1.)+cartilage*(color-(.092*marks+vec3f(.086,.146,.21)*spots)*coverage);
   N=normalize(N+micro*cartilage*(.071+.093*marks)*coverage);
   gloss+=cartilage*(.028+.093*pock);
   spec+=cartilage*(.071+.041*branches-.042*marks);
 }
 }else{
 if(pos.y<142.5 && abs(pos.x)>9.){
   // Fine capillary variation, soft pigmentation, and the falloff into the axilla.
   let radius=abs(pos.x)-18.16;
   let arc=pos.y-110.93;
   let face=smoothstep(.45,2.77,pos.z);
   let point=exp(-sq((arc+.58)/1.784)-sq((radius+.23)/1.81))*(1.-smoothstep(-2.,.06,pos.z));
   let hinge=exp(-sq((arc+.12)/3.113));
   let warmth=.074*hinge+.068*point+.052*exp(-sq((pos.y-129.7)/5.75));
   let detail=1.-smoothstep(.06,.17,footprint);
   let grain=dermis(pos*3.71)+.54*dermis(pos*9.14);
   let spot=dermis(pos*5.56);
   let dust=smoothstep(.815,.984,spot)*detail*smoothstep(77.,92.,pos.y);
   let inner=(1.-smoothstep(12.4,16.7,abs(pos.x)))*smoothstep(122.,134.,pos.y);
   // The two short lines follow the cubital fossa across the hinge.
   // The rear of the ulna carries a few finer transverse wrinkles.
   let line=arc-.327+.27*radius-.047*sq(radius)+.081*dermis(pos*1.86);
   let crease=face*(exp(-sq(line/.166))+.49*exp(-sq((line-.497+.107*radius)/.096)));
   let grainLine=arc+.227+.213*radius+.13*dermis(pos*2.36);
   let folds=point*(.43+.57*detail)*(.63+.37*cos(27.8*grainLine+1.64*pos.z));
   let capillaries=dermis(pos*.716+16.)-.5;
   tint=mix(tint,vec3f(.804,.553,.451),.42);
   tint*=vec3f(1.,.99-.706*warmth,.957-warmth)*(1.+.067*(grain-.78)-.137*dust);
   tint*=1.+vec3f(.058,.088,.097)*capillaries;
   ao=.924-.25*inner-.084*crease-.042*folds;
   N=normalize(N+micro*(.042+.093*folds)*detail);
   wrap=.41;spec=.081;
   if(pos.y>=90.){
     let angle=6.2831853*uv.x;
     let height=100.*uv.y;
     let side=sin(angle);
     let outer=smoothstep(-.91,.44,side);
     // The lateral arm takes more sun. The inner arm and the softer
     // skin inside the elbow show a little more colour from below.
     let cubital=exp(-sq((height-106.09)/2.431))*smoothstep(-.43,.71,cos(angle));
     let blood=dermis(pos*.976+vec3f(8.,6.,4.))-.49;
     let mottling=dermis(pos*2.641-vec3f(1.86,0.,10.))-.5;
     let heterogeneity=dermis(pos*.295+vec3f(14.,6.9,2.41))-.5;
     let veinPos=side+.473+.172*sin(height*.39)-.077*sin(.814*height+.33)+.031*capillaries;
     let fineVein=exp(-sq(veinPos/.087))*smoothstep(.06,.61,cos(angle))*exp(-sq((height-107.9)/9.4));
     let warm=cubital*.077+.058*point+.038*hinge-.023*side;
     tint*=vec3f(.968,.974,.987)+.042*(1.-outer)+
       vec3f(.05,.079,.088)*heterogeneity+vec3f(.038,.059,.055)*blood+
       vec3f(.028,.044,.042)*mottling-vec3f(.069,.38,.29)*warm-
       vec3f(.031,.005,.009)*fineVein;
     // The crease is highest on the inside of the elbow. It closes
     // into a short tilted fold, then relaxes as the arm extends.
     let id=select(3u,25u,pos.x>0.);
     let signX=sign(pos.x);
     let hum=normalize((scene.bones[id]*vec4f(-4.44*signX,27.94,-1.06,0.)).xyz);
     let rad=normalize((scene.bones[id+1u]*vec4f(-4.84*signX,24.51,-1.94,0.)).xyz);
     let pressure=1.-smoothstep(-.421,.852,dot(hum,rad));
     let pivot=(scene.bones[id]*vec4f(18.16*signX,110.93,.66,1.)).xyz;
     let frontAxis=normalize(hum-rad+vec3f(1.e-6));
     let sideAxis=normalize(cross(rad,hum)+vec3f(1.e-6));
     let midAxis=normalize(hum+rad+vec3f(1.e-6));
     let relative=o.w-pivot;
     let crossArm=dot(relative,sideAxis);
     let cover=smoothstep(.18,1.822,dot(relative,frontAxis))*exp(-sq((pos.y-110.93)/3.51));
     let ruga=dot(relative,midAxis)+.122*signX*crossArm-.112+.086*dermis(pos*1.376);
     let detail=1.-smoothstep(.074,.271,footprint);
     let profile=exp(-sq(ruga/(.104+.261*footprint)));
     let crease=profile+.383*exp(-sq((ruga+.355+.034*crossArm)/(.084+.23*footprint)));
     let pool=exp(-sq(ruga/.671));
     let closure=pressure*cover;
     tint*=1.-vec3f(.073,.118,.134)*closure*(pool+.419*detail*crease);
     ao*=1.-closure*(.083*detail*crease+.049*pool);
     N=normalize(N-.079*closure*detail*profile*foldSlope(ruga*19.)*midAxis);
     // Isolate hair follicles from larger pigment spots. Use a whole
     // number of pores around the ring to close the UV seam.
     let coverage=1.-smoothstep(.018,.078,footprint);
     let field=vec2f(147.*uv.x,6.16*height)+.17*vec2f(blood,capillaries);
     let tile=floor(field);
     let local=fract(field);
     let cell=vec2f(tile.x-floor(tile.x/147.)*147.,tile.y);
     let seed=hash(cell);
     let offset=local-vec2f(.5)-.627*vec2f(seed-.5,hash(cell+72.12)-.5);
     let rel=offset*vec2f(1.,.853);
     let square=dot(rel,rel);
     let mask=smoothstep(.245,.79,hash(cell+1.76))*coverage*outer;
     let follicle=exp(-square*143.)*mask;
     let halo=exp(-square*32.)*mask;
     let x=orient*normalize(seamFlow+vec3f(1.e-8));
     let y=-orient*normalize(knotFlow+vec3f(1.e-8));
     let tuft=offset.x*x+offset.y*y;
     let dry=coverage*(.66+.71*point+.42*hinge);
     tint*=1.-vec3f(.117,.137,.126)*follicle-vec3f(.024,.038,.041)*halo;
     N=normalize(N+tuft*(1.02*halo-3.716*follicle)+micro*(.093*dry));
     gloss=.316-.071*point+.033*cubital+.039*capillaries;
     spec=.051-.024*point+.012*outer;
     wrap=.341;
     ao*=1.-.121*smoothstep(98.,109.,height)*(1.-smoothstep(-1.,-.22,side));
   }
   if(pos.y<80.&&abs(o.uv.z)>.5){
     // Individual extensor lines fan out across the knuckle and
     // break up at the sides. The pad has fewer, deeper creases.
     let thumb=o.uv.z<0.;
     let id=round(abs(o.uv.z));
     let margin=abs(o.uv.z)-id;
     let a=uv.x*6.2831853;
     let t=uv.y;
     let theta=a+select(.0,1.25,thumb);
     let faceDir=sin(theta);
     let top=smoothstep(.022,.823,faceDir);
     let pad=smoothstep(.015,.858,-faceDir);
     let f=cos(a);
     let joint0=t-.447-.014*f;
     let joint1=t-select(.739,.693,thumb)+.011*f;
     let base=abs(joint0)<abs(joint1)&&!thumb;
     let y=select(joint1,joint0,base);
     let bow=cos(theta);
     let seed=id*3.41+select(.0,2.19,pos.x>0.)+select(1.4,.0,base);
     let freckles=noise(vec2f(t*67.+seed,2.46*bow+seed));
     let relief=noise(vec2f(13.6*bow,t*137.)+seed)-.5;
     let tilt=.008*sin(seed*2.17);
     let arch=y+.014+.016*bow*bow+tilt*bow+.0035*relief+.0081*(freckles-.5);
     let pxT=footprint*select(.126,.156,id==4.);
     let kink=.006*sin(4.52*bow+seed);
     let hinge=knuckleFold(arch+.014+kink,bow-.176,.0038,.94,pxT)
       +.82*knuckleFold(arch-.004+.006*bow,bow+.231,.0036,.838,pxT)
       +.74*knuckleFold(arch-.018-.004*cos(bow*7.+seed),bow-.047,.0043,.715,pxT)
       +.43*knuckleFold(arch+.031-.019*bow,bow+.103,.0029,.546,pxT)
       +.35*knuckleFold(arch+.008+.061*bow,bow-.14,.0024,.498,pxT);
     let crease=y+select(.007,-.007,base)*f*f+.0021*relief;
     let neighbour=t-select(select(.759+.009*f,.722+.006*sin(a),thumb),.419-.014*f,base);
     let flexion=knuckleFold(crease,bow,.0041,1.33,pxT)
       +.56*knuckleFold(neighbour+.003*kink,bow+.05,.0033,1.069,pxT);
     // The extensor surface is drawn taut when the joint closes.
     // Use relative bone rotation, independent of wrist pose, so a
     // held object, a gesture and a manual bend agree.
     let first=select(6u,28u,o.joint>=28u)+3u*u32(clamp(id-1.,0.,4.));
     let link=first+select(1u,0u,base||thumb);
     let bend=1.-dot(scene.bones[link][1].xyz,scene.bones[link+1u][1].xyz);
     let flex=smoothstep(.025,.866,bend);
     let skinStress=.985+.46*(noise(vec2f(3.3*bow,t*65.)+seed)-.5);
     let folds=hinge*top*select(.89,1.15,base)*(1.-.442*flex)*skinStress
         +flexion*pad*(1.376+.621*flex);
     let warm=exp(-sq(y/.069))*(.43+.41*abs(bow)+.23*freckles);
     let distal=smoothstep(.771,.984,t);
     let flush=warm+.87*distal;
     let blood=dermis(pos*1.413+vec3f(2.1,6.4,1.83))-.48;
     let weave=noise(vec2f(t*379.+1.37*bow,43.*bow)+relief);
     let variation=.084*blood+.046*relief+.037*(weave-.54);
     tint=mix(tint,vec3f(.923,.519,.453),.37*flush+.092*pad);
     tint*=1.+variation*vec3f(.74,1.,.95);
     // A faint flush rims the blanched area. It follows the point of
     // contact and recedes on release, even if the pose is held.
     let touch=scene.padContacts[select(0u,1u,o.joint>=25u)];
     if(touch.compression>0.&&(thumb||id==1.)){
       let d=distance(o.w,touch.centre);
       let edge=exp(-sq((d-.365)/.19));
       let pale=1.-smoothstep(.16,.342,d);
       tint+=touch.compression*(vec3f(.031,.082,.054)*pale+vec3f(.013,-.023,-.017)*edge);
     }
     // Light scattering at the cuticle extends only a fraction of a
     // millimetre onto the skin. The crease itself stays in the seam.
     let border=margin+.016*(weave-.5)+.017*relief;
     let cuticle=exp(-sq((border-.012)/.028));
     let foldLip=exp(-sq((border-.061)/.029));
     let cuticleBed=exp(-sq((border-.092)/.119));
     tint+=vec3f(.056,.051,.041)*foldLip+vec3f(.033,.014,.012)*cuticle;
     tint+=vec3f(.018,-.016,-.008)*cuticleBed*(1.08+relief);
     tint*=1.-detail*(.14*folds.x+.038*warm*relief+.04*cuticle);
     let opening=.237+.026*sin(a)-.012*f-.013*cos(2.*a)+vec4f(.011,0.,.005,-.007)[min(u32(id)-1u,3u)];
     let cuff=smoothstep(.0,.066,t-select(opening,.528,thumb));
     ao*=.707+.293*cuff;
     N=normalize(N+micro*.046*detail*(.65+warm));
     let T=normalize(-orient*knotFlow+vec3f(.00000004));
     let U=normalize(orient*seamFlow+vec3f(.00000004));
     let fine=1.-smoothstep(.008,.0241,footprint);
     let strain=flex*warm*(top-.68*pad);
     if(fine>.0&&faceDir>-.32){
       let radialCoord=atan2(-cos(theta),sin(theta));
       let s=vec2f(radialCoord*select(.694,.872,thumb),t*select(7.86,6.26,id==4.));
       let handSeed=id*2.21+select(.0,.79,pos.x>0.);
       let slope=radialCoord*.223+.103*sin(handSeed*8.17+t*2.11);
       let a1=vec2f(.53+slope,.883);
       let a2=vec2f(-.607+slope,.791);
       let criss=skinFurrow(s,normalize(a1),handSeed,footprint)
               +.87*skinFurrow(s,normalize(a2),handSeed+2.31,footprint);
       let reliefWeight=fine*smoothstep(-.32,.229,faceDir)*(1.-.635*strain);
       tint*=1.+(.01-.052*criss.x+.023*micro.y)*reliefWeight;
       N=normalize(N+reliefWeight*(.201*(U*criss.y+T*criss.z)
           +micro*(.037+.098*cuticleBed)));
     }
     N=normalize(N+detail*(T*(.397*folds.y+.077*relief*(1.-.54*strain))+U*.048*(weave-.5)));
     // Curving ridges on the pulp. Vary the core position and tilt
     // by digit and hand, with loops opening towards the little finger.
     // All directions are in the digit's material coordinates.
     let scale=select(.685,.878,thumb);
     let h=(t-select(.883,.857,thumb))*select(7.38,7.81,thumb);
     let x=scale*atan2(cos(theta),-sin(theta));
     let core=vec2f(x+.074*sin(seed),h+.071*cos(1.4*seed)-.061*x*x);
     let slant=.27+.159*sin(seed*3.69);
     let axis=normalize(vec2f(1.,slant));
     let e=vec2f(-axis.y,axis.x);
     let c=vec2f(dot(axis,core),.82*dot(e,core));
     let whorl=id==3.||thumb;
     let turn=select(.22,.96,whorl);
     let side=.5*(c.x+sqrt(c.x*c.x+.0054));
     let path=vec2f(mix(side,c.x,turn),c.y);
     let radial=path/(length(path)+.0001);
     let weight=smoothstep(-.865,-.404,h)*select(1.,.0,id==4.);
     let padArch=exp(-sq((x-.073)/.403));
     let field=-h+.135*padArch-.062*x;
     let pitch=.0412+.0014*cos(seed);
     let drift=.279*noise(4.12*core+seed)+.128*noise(uv*29.91+seed);
     let wave=mix(field,length(path),weight)/pitch+drift;
     let ridge=sin(6.2831853*wave);
     let crest=pow(max(.0,cos(6.2831853*wave)),2.4);
     let slope=radial.x*mix(smoothstep(-.098,.098,c.x),1.,turn)*axis+.82*radial.y*e;
     let direction=normalize(mix(vec2f(-1.663*(x-.073)*padArch-.062,-1.),slope,weight)+vec2f(.0001));
     let skin=pad*fine*(1.-smoothstep(.923,.996,t))*(1.-.86*warm);
     let support=skin*(.731+.395*noise(uv*74.21+seed));
     N=normalize(N+.119*support*ridge*(U*direction.x+T*direction.y));
     tint*=1.+support*(.074*crest-.031);
     gloss=.354+.067*top+.067*strain+.071*foldLip;
     spec=.068+.098*top+.012*strain+.038*cuticleBed;
     wrap=.394+.128*distal;
   }
 }else{
 let throat=smoothstep(2.,4.,pos.z)*(1.-smoothstep(4.,6.2,abs(pos.x)));
 ao=.91-.31*throat*exp(-sq((pos.y-151.18)/2.12))-.161*(1.-smoothstep(144.,148.,pos.y));
 tint=mix(tint,vec3f(.815,.567,.448),select(.88,.16,abs(pos.x)>5.2));
 tint*=.987+.032*dermis(pos*4.4);
 }
 }
 tint+=micro.x*.023;
 }else if(m==3||m==5){
 gloss=.31;spec=.014;wrap=.23;
 if(m==3){tint*=.81+.37*noise(sampleP*22.);}
 }else if(m==4){
 gloss=.54;spec=.30;wrap=.04;N=normalize(N+micro*.032);
 }else if(m==6||m==8){
 let weave=sin(54.*sampleP.x+45.*sampleP.y)*sin(sampleP.y*92.-sampleP.x*33.);
 let scale=1.-smoothstep(.016,.068,px);
 tint*=1.+(pores-.5)*.087+weave*.105*scale;
 N=normalize(N+micro*select(.16,.073,m==8)+vec3f(weave*.068*scale,0.,0.));
 gloss=select(.18,.37,m==8);spec=select(.047,.138,m==8);
 }else if(m==7){emit=2.8;}
 else if(m==25){
   // Keratin over a vascular bed. The bed ends on a soft smile
   // line under the plate. The pale free margin wraps below the tip.
   let x=uv.x*2.-1.;
   let side=abs(x);
   let id=abs(o.uv.z);
   let root=uv.y+.157*side*side;
   let tilt=.014*sin(id*4.21)*x;
   let fiber=noise(vec2f(uv.x*54.+.31*sin(uv.y*2.),uv.y*2.14)+id*8.5);
   let grain=noise(uv*vec2f(9.4,5.81)+id*4.1);
   let edge=uv.y-.109*x*x-tilt+.023*(grain-.5)-.013*sin(id*1.7);
   let moon=1.-smoothstep(.076,.151,root+.022*grain-.012*sin(id*2.493)-select(.0,.065,id>4.5));
   let bare=1.-smoothstep(-.6,.5,o.uv.z);
   let ivory=mix(smoothstep(.875,.943,edge),.878,bare);
   let band=exp(-sq((edge-.851)/.042));
   let seal=exp(-sq((side-.976)/.07))+.72*exp(-sq(uv.y/.045));
   let blush=exp(-sq((uv.y-.629)/.314));
   let clear=1.-smoothstep(.42,1.,side);
   tint=mix(vec3f(.852,.48,.438),vec3f(.941,.657,.617),.24+.698*clear);
   tint+=vec3f(.029,-.052,-.052)*blush+vec3f(.029,-.042,-.034)*band;
   // Local pressure changes the bed under the clear coat, leaving the
   // free margin, moon and specular image of the light undisturbed.
   let touch=scene.padContacts[select(0u,1u,o.joint>=25u)];
   if(touch.compression>0.&&(id==1.||id==5.)){
     let pole=select(.105,-.133,id==5.);
     let transverse=x-pole-.034*(grain-.5);
     let arc=uv.y+.172*transverse*transverse-.041*transverse+.024*(grain-.5);
     let cushion=exp(-sq(transverse/.687)-sq((arc-.689)/.155));
     let pool=exp(-sq((arc-.42)/.184)-sq(transverse/.88));
     let bed=(1.-moon)*(1.-ivory)*(1.-bare);
     tint+=touch.compression*bed*(vec3f(.024,.119,.111)*cushion+vec3f(.008,-.032,-.022)*pool);
   }
   tint=mix(tint,vec3f(.992,.845,.766),.437*moon+.644*ivory);
   // A translucent lip extends a little way onto the nail. Keep the
   // pink of the bed and its subtle striations visible under the coat.
   let baseFold=min(uv.y,.53*(1.-side))+.021*(grain-.5)+.016*(fiber-.5);
   let wick=exp(-sq((baseFold-.049)/.017))*(1.-smoothstep(.68,.938,uv.y));
   tint=mix(tint,vec3f(.873,.622,.491),.319*(1.-smoothstep(.01,.065,baseFold)));
   tint+=wick*vec3f(.044,.042,.047);
   let softness=1.-smoothstep(.007,.026,footprint);
   tint*=(1.-.072*seal)*(1.+(fiber-.5)*.061*softness+.065*(grain-.5));
   let sidewall=normalize(orient*seamFlow+vec3f(1.e-7));
   let roll=(.024*(fiber-.5)+.006*(grain-.5))*(1.-smoothstep(.019,.056,footprint));
   N=normalize(N+sidewall*roll);
   gloss=.756+.038*(fiber-.5)-.244*bare;spec=.161-.088*bare;wrap=.337+.121*bare;
 }
 else if(m==27&&sensor==0.){
   let display=instrumentDisplay(uv,duvdx,duvdy,o.uv.z,pos.x>0.,N,V,L);
   return vec4f(finish(display*bright,o.pos.xy).rgb,1.);
 }
 else if(m==9||m==26){
   let k=select(1.,.5,m==9);
   tint=textureSampleGrad(atlas,samp,uv*k,duvdx*k,duvdy*k).rgb;
   gloss=.32;spec=.048;
   let weave=1.-smoothstep(.027,.091,footprint);
   N=normalize(N+micro*.029*weave);
   if(m==26&&scene.range.z<.5&&(o.joint==0u||o.joint==21u||o.joint==43u)){
     // Heat-set ink sits proud of the enamel by a fraction of a
     // millimetre. Use the same filtered legend as the colour pass.
     let dx=vec2f(.00079,0.);let dy=vec2f(.0,.00101);
     let dl=textureSampleGrad(atlas,samp,uv-dx,duvdx,duvdy).rgb;
     let dr=textureSampleGrad(atlas,samp,uv+dx,duvdx,duvdy).rgb;
     let dt=textureSampleGrad(atlas,samp,uv-dy,duvdx,duvdy).rgb;
     let db=textureSampleGrad(atlas,samp,uv+dy,duvdx,duvdy).rgb;
     let a=normalize(orient*seamFlow+vec3f(.0000001));
     let b=normalize(-orient*knotFlow+vec3f(.0000001));
     let ink=vec3f(.45,.373,.177);
     N=normalize(N+.28*weave*(a*dot(dl-dr,ink)+b*dot(dt-db,ink)));
     gloss=.461+.117*dot(tint,ink);spec=.087;
   }
   tint*=1.+(pores-.5)*.113*weave;
 }
 if(!outfit&&m>=12 && m<=15 && sensor==0.){
   let oral=pow(tint,vec3f(2.2));
   let cavity=exp(-sq(pos.x/1.67));
   let joy=clamp(scene.pose.w,0.,1.);
   let jaw=scene.facePose.x;
   let arc=smileArc(joy,jaw);
   let illumination=.094+.299*jaw+(.504-.174*jaw)*arc;
   var wet=vec3f(.012,.002,.002);
   if(m==12){
     let sheen=max(0.,dot(N,H));
     let reveal=exp(-uv.y*.693)*(.48+.52*cavity);
     wet=oral*(.031+.023*illumination+reveal*(.342+.268*max(0.,dot(N,L))));
     wet+=vec3f(.09,.055,.049)*pow(sheen,56.)*reveal;
   }
   if(m==13){wet=oral*(.073+.262*illumination)*(.411+.718*cavity);}
   if(m==14||m==15){wet=dentalLight(o,N,V,L,oral,illumination,pores,micro,footprint);}
   return vec4f(finish(wet*bright,o.pos.xy).rgb,.093);
 }
 if(m>=16 && m<=21 && sensor==0.){
 // Tile in centimetres in the pattern. A three-end twill alternates
 // warp and weft on diagonals. First filter the fibre twist, then the
 // crossing of individual yarns, retaining the broader rib at distance.
 let chart=(o.clothWidth!=0.);
 let st=select(vec2f(pos.x+.61*pos.z,pos.y+.041*pos.z),uv,chart);
 let patternFootprint=select(footprint,max(length(duvdx),length(duvdy)),chart);
 let scale=max(footprint,patternFootprint);
 let yarn=1.-smoothstep(.031,.094,scale);
 let braid=1.-smoothstep(.062,.19,scale);
 let grit=dermis(pos*9.48)-.5;
 let brushed=noise(st*vec2f(1.9,56.))-.5;
 let textile=(m==16||m==21);
 let tangent=normalize(knotFlow-N*dot(knotFlow,N)+vec3f(1.e-8));
 let weft=cross(N,tangent);
 let shift=.029*noise(st*3.3)+.017*noise(st*14.5);
 let tiles=st*select(vec2f(10.11,11.82),vec2f(8.52,8.09),m==21)+vec2f(shift,-shift);
 let turn=tiles.x-tiles.y;
 let warp=sin(2.094395*turn);
 let shadowLine=cos(2.094395*turn);
 let across=fract(tiles)-.5;
 let slopes=sin(across*6.2831853);
 let faces=cos(across*6.2831853);
 let over=smoothstep(-.56,.16,shadowLine);
 let crossing=mix(faces.y,faces.x,over);
 let thread=mix(slopes.y,slopes.x,over);
 let strand=normalize(mix(weft,tangent,over)+vec3f(.000001));
 let sideT=cross(N,strand);
 let yarnN=sideT*(.153*thread)+strand*(.022*warp);
 let braidN=(weft-tangent)*(.013*warp);
 let textileBump=braidN*braid+yarnN*yarn+micro*.015*braid;
 let press=clamp(o.uv.z,0.,1.);
 let flex=1.-smoothstep(.47,1.03,surfaceRatio);
 let pull=smoothstep(1.02,1.77,surfaceRatio);
 let foldColor=1.-.073*flex+.049*pull;
 let ebb=dermis(pos*vec3f(1.42,2.6,1.68))-.5;
 let bias=dermis(pos*vec3f(4.1,6.73,5.13))-.5;
 let grainN=(weft*ebb+tangent*bias)*(1.-smoothstep(.23,.54,footprint));
 // Pressure from a lock-stitch ripples the cut edge and burnishes its
 // folded margin. It stretches with the panel throughout a bend.
 let hem=min(st.x,abs(o.clothWidth-st.x));
 let folded=select(.0,1.-smoothstep(.075,1.15,hem),o.clothWidth>0.);
 let seam=sin(16.44*st.y+2.53*noise(st*.92)+5.3*hem);
 let pressure=folded*seam*braid*(.022+.032*flex);
 let acrossSeam=select(-1.,1.,st.x>.5*o.clothWidth);
 let margin=exp(-sq((hem-.17)/.107))*select(.0,1.,o.clothWidth>0.);
 let ripple=tangent*pressure+weft*(pressure*.47+acrossSeam*margin*.063*braid);
 N=normalize(N+ripple+textileBump*select(.092,.83,textile)+grainN*select(.017,.041,textile));
 if(chart&&m!=19){
   let e=o.gather;
   let gain=1.-smoothstep(.132,.36,scale);
   let tension=1.-smoothstep(.142,.43,-min(e.x,e.y));
   let local=st+.421*vec2f(noise(st*.4),noise(st*.341+.55));
   let smock=fineGather(local,e,1.06*sign(pos.x)+.323*sin(pos.z*.581));
   let hemFade=select(1.,mix(.36,1.,smoothstep(.041,.551,hem)),o.clothWidth>0.);
   let continuous=smoothstep(.025,.866,abs(pos.x));
   let amount=gain*(.494+.506*tension)*continuous*hemFade*select(.048,.122,textile);
   let biasX=sign(dot(weft,orient*seamFlow));
   let foldN=biasX*weft*smock.x-tangent*orient*smock.y;
   N=normalize(N+amount*foldN);
   tint*=1.+amount*smock.z*.282;
 }
 gloss=.43;spec=.056;wrap=.14;
 if(m==16){
    N=normalize(N+weft*warp*press*.021*braid);
    tint*=foldColor*(1.+.23*yarn*crossing+.051*braid*shadowLine+.15*braid*grit);
    if(scene.range.z>.5 && chart){
       // Woven restraint cloth. The doubled yarns keep their real spacing
       // through a fold and merge smoothly once a check is subpixel.
       let lev=1.-smoothstep(.103,.286,scale);
       let cell=2.*3.14159265*st/vec2f(.622,.639);
       let bar=pow(.5+.5*cos(cell),vec2f(11.));
       let side=sin(cell)*bar*lev;
       tint*=1.+.042*lev*(bar.x+bar.y-.342);
       N=normalize(N-.112*(side.x*weft+side.y*tangent));
    }
    gloss=select(.41,.24,scene.range.z>.5);spec=select(.089,.047,scene.range.z>.5);
 }
 if(m==17){
   let flake=smoothstep(.84,.98,pores)*(1.-smoothstep(.012,.041,footprint));
   gloss=.705+.047*ebb;spec=.37;
   // The front insert is a laminated stretch twill. Its yarn is
   // visible beneath the clear skin, unlike the harder leg protectors.
   if(abs(o.clothWidth-10.3)<.01){
     gloss=0.463+.036*ebb;spec=0.105;
     N=normalize(N+textileBump*.52+grainN*.031);
     tint*=1.+.073*crossing*braid-.057*yarn*shadowLine;
     if(scene.range.z<.5){
       // The sleeve-side insert is woven from a more absorbent yarn.
       // Its wider paired ribs change direction below the ivory binding.
       let side=1.-smoothstep(.179,.239,o.c.g);
       let rib=st.x*20.1+st.y*7.44+.16*shadowLine*yarn;
       let ridges=side*braid;
       N=normalize(N+ridges*(.056*weft*sin(rib)+.271*yarnN));
       tint*=1.+ridges*(.072*cos(rib)+.062*crossing);
       gloss-=.074*side;
     }
   }
   // Satin-coated Pilot shoulder panel. Keep the knit legible
   // as the sleeve rolls away from the studio strip.
   if(abs(o.clothWidth-14.56)<.005 && scene.range.z<.5){
     gloss=.548+.034*ebb;spec=.175;
     N=normalize(N+textileBump*.291+grainN*.023);
     tint*=1.+.045*crossing*braid-.031*yarn*shadowLine;
   }
   // Thin satin finish over the woven backing of Pilot's long rails
   // and dorsal guards. Retain the finer polish on the hard fittings.
   if(scene.range.z<.5 && chart && abs(o.clothWidth-10.3)>.01 && abs(o.clothWidth-14.56)>.005){
     gloss=.579+.045*ebb;spec=.221;
     N=normalize(N+textileBump*.196+grainN*.024);
     tint*=1.+.051*crossing*braid-.039*yarn*shadowLine;
   }
   tint*=foldColor*(1.+(.047*thread+.112*grit)*yarn+.036*ebb+.105*flake);
 }
 if(m==18){gloss=.677;spec=.26;tint*=1.+.046*brushed*yarn+.018*ebb-.056*flex;}
 if(m==19){
   gloss=.684;spec=.53;
   if(machined){
     // Fine polish follows the metal in bind space. Let the grain
     // integrate to a smooth highlight at portrait distance.
     let buff=pos.y+.431*pos.z+.041*pos.x;
     let scuff=noise(vec2f((pos.x-.241*pos.z)*13.4,buff*127.))-.5;
     let cut=scuff*(1.-smoothstep(.008,.031,footprint));
     tint*=1.+.068*cut+.036*grit*braid;
     N=normalize(N+.023*cut*weft);
   }else{
     tint*=1.+.284*brushed*yarn;
     N=normalize(N+.052*brushed*yarn*weft);
   }
 }
 if(m==20){
   gloss=.34;spec=.055;tint*=1.+.226*braid*grit+.084*ebb;
   if(scene.range.z<.5 && abs(o.clothWidth-8.86)<.005){
     // Elastic rib in the upper stand. Close an integral number of
     // ribs around the neck and flatten them inside the two welts.
     let zone=smoothstep(2.39,2.539,st.x)*(1.-smoothstep(4.389,4.621,st.x));
     let phase=st.y*(172.*6.2831853/(.307*139.))+.092*warp*yarn;
     let wale=.5+.5*cos(phase);
     let rib=zone*(1.-smoothstep(.063,.184,scale));
     let valley=wale*wale*wale;
     N=normalize(N+rib*(.131*orient*tangent*sin(phase)*wale+.284*yarnN)+.11*textileBump);
     tint*=1.+zone*vec3f(.361,.491,.585)+rib*(.081-.362*valley+.096*yarn*crossing);
     gloss=.367-.093*zone;
   }
   if(abs(o.clothWidth-3.817)<.004){
     // Leather finger stays. Cut a suede gusset into the sides,
     // sinking the lockstitch slightly into the burnished facing.
     let roll=1.-smoothstep(.274,.324,st.x);
     let around=.307*vec4f(19.,20.,18.,17.)[min(3u,(o.joint-select(6u,28u,o.joint>=28u))/3u)];
     let gusset=abs(sin(uv.y*6.2831853/around))-.464;
     let insert=(1.-smoothstep(-.076,.04,gusset))*(1.-roll);
     let piping=exp(-sq(gusset/.055))*(1.-roll);
     let seam=exp(-sq((st.x-.302)/.037));
     let bite=exp(-sq((st.x-.213)/.053));
     let nap=noise(st*37.+.47*brushed);
     tint=mix(tint,vec3f(.048,.061,.073),.7*insert);
     tint*=1.+braid*(.156*(nap-.47)+.24*grit+.291*roll-.395*seam-.204*bite+.358*piping);
     N=normalize(N+textileBump*(.206+.606*insert)+.064*grainN+.036*micro*braid);
     // Three punched vents along the stay. Use arc length so the
     // holes keep their size when the sleeve tapers.
     let along=clamp(round((st.x-.705)/.357),0.,2.);
     let hole=vec2f(st.x-(.705+.357*along),st.y-.25*around);
     let d=length(hole);
     let rim=exp(-sq((d-.067)/.025))*braid;
     let inside=braid*(1.-smoothstep(.026,.069,d));
     let slope=hole.x*weft*sign(dot(weft,orient*seamFlow))-hole.y*orient*tangent;
     N=normalize(N-5.27*rim*slope);
     tint*=1.+.182*rim-.841*inside;
     gloss=.406+.14*roll-.12*insert+.076*grit-.228*inside;
     spec=(.083+.049*roll-.047*insert)*(1.-.886*inside);
   }
   if(scene.range.z<.5 && abs(o.clothWidth-1.481)<.005){
     // The glove pads have staggered breath holes inside a smooth
     // stitched margin. Let the ribs stand on an undrilled land.
     let roll=smoothstep(.289,.38,hem)*smoothstep(.051,.15,min(st.y,1.728-st.y));
     let pad=roll*smoothstep(.058,.149,min(abs(st.y-.847),abs(st.y-1.229)));
     let dots=st*vec2f(5.46,5.89);
     let cell=fract(dots+vec2f(.5*floor(dots.y),.0))-.5;
     let groove=exp(-sq((length(cell)-.193)/.089))*pad*braid;
     let slope=cell.x*weft*sign(dot(weft,orient*seamFlow))-cell.y*orient*tangent;
     N=normalize(N-1.17*groove*slope+.029*grainN);
     tint*=1.-pad*(.041+.512*exp(-dot(cell,cell)*38.)*braid)+.108*groove;
     gloss=.35-.065*roll;
   }
   if(scene.range.z<.5 && (abs(o.clothWidth-2.31)<.005||abs(o.clothWidth-1.161)<.005||abs(o.clothWidth-3.34)<.005)){
     // Faced webbing on the belt, keeper loops and shoulder return.
     N=normalize(N+textileBump*.41+grainN*.029);
     tint*=1.+.081*crossing*yarn-.057*braid*shadowLine;
   }
   if(o.clothWidth< -4.5){
     // A soft goatskin panel on the thumb. The denser palm insert
     // terminates at a curved, stitched skive.
     let line=st.x-6.18+.872*sin(st.y*.637)+.12*st.y;
     let protect=smoothstep(-.019,.019,line)*(1.-smoothstep(7.81,8.31,st.x));
     let seam=exp(-sq(line/.061));
     let across=sign(dot(weft,orient*seamFlow))*weft;
     let slope=-line/.083*exp(-sq(line/.119));
     let p=st*vec2f(5.1,5.61);
     let cell=fract(p+.5*floor(p.y)*vec2f(1.,0.))-.5;
     let rim=exp(-sq((length(cell)-.173)/.084));
     let drill=exp(-dot(cell,cell)*47.);
     let grain=noise(st*17.+grit*1.46);
     let grip=protect*braid;
     let detail=cell.x*across-orient*cell.y*tangent;
     N=normalize(N+braid*.297*slope*across-grip*rim*1.282*detail+.039*yarn*grainN);
     tint*=1.-.46*seam+.342*protect-.38*drill*grip+.182*yarn*(grain-.5);
     gloss=.397-.074*protect+.051*yarn*(grain-.5);
   }
   if(abs(o.clothWidth+4.)<.01){
     // Rows of shallow recessed grip dots. Their pitch stays in the
     // pattern when the leg bends, and averages out at a distance.
     let coord=st*vec2f(3.2,3.71);
     let pt=fract(vec2f(coord.x+.5*floor(coord.y),coord.y))-.5;
     let d=length(pt*vec2f(1.,.91));
     let detail=1.-smoothstep(.048,.181,scale);
     let zone=1.-smoothstep(1.22,1.63,abs(st.x)+.72*pow(abs(st.y)/5.75,4.));
     let bead=exp(-sq((d-.212)/.092))*detail*zone;
     let dotN=normalize(pt.x*weft+pt.y*tangent+vec3f(.000001));
     N=normalize(N-.294*dotN*bead);
     tint*=1.-.35*zone*(.106+detail*(.894-smoothstep(.066,.213,d)));
     gloss=.433+.05*bead;
   }
 }
 if(m==21){
   // Recessed spacer knit over the expansion zones. A fine pale
   // eyelet surrounds the shadow at the centre of an open cell.
   let rib=st*vec2f(2.6,2.98);
   let eyelet=fract(vec2f(rib.x+.5*floor(rib.y),rib.y))-.5;
   let d=length(eyelet*vec2f(1.22,.91));
   let body=1.-smoothstep(.094,.272,d);
   let rim=exp(-sq((d-.253)/.079));
   let hole=(weft*eyelet.x+tangent*eyelet.y)*rim;
   N=normalize(N-.392*hole*braid+.042*yarnN);
   gloss=.29;spec=.048;
   if(abs(o.clothWidth-5.32)<.005&&pos.y<79.&&scene.range.z<.5){
     // Segmented silicone on a stretch-knit palm. The raised tread
     // stops short of the two folds cut into the palm insert.
     let f=uv/vec2f(5.32,4.26);
     let delta=f.y-.355-.102*f.x;
     let life=f.y-.679+.251*f.x;
     let split=min(abs(delta),abs(life)+.16*smoothstep(.32,.61,f.x));
     let edge=min(hem,min(st.y,4.26-st.y));
     let ink=min(edge-.288,split*4.26-.136);
     let tread=smoothstep(-.018,.06,ink);
     let binding=exp(-sq((ink+.025)/.03));
     let land=exp(-sq((ink-.054)/.053));
     let U=weft*sign(dot(weft,orient*seamFlow));
     let T=-tangent*orient;
     let q=st-vec2f(.04+.15*(f.y-.5),.28+.087*st.x);
     let v=q.x/.96;
     let a=2.*fract(.5*v)-1.;
     let w=(q.y+.344*abs(a))/.368;
     let b=vec2f(fract(v)-.5,fract(w)-.5);
     let y=length(vec2f(max(abs(b.x)-.268,0.)*2.76,b.y));
     let relief=exp(-sq((y-.216)/.119))*tread*braid;
     let cell=(1.-smoothstep(.12,.273,y))*tread*braid;
     let axis=U*sign(b.x)*smoothstep(.253,.331,abs(b.x))+
              (T+U*(.3583*sign(a)-.087))*sign(b.y);
     let warpN=(.61*f.x-.24)*U-T;
     N=normalize(N+relief*.329*axis-.682*textileBump*tread+warpN*.123*land*sign(delta));
     let inkColor=mix(vec3f(.107,.136,.147),vec3f(.189,.228,.239),cell);
     tint=mix(tint*1.19,inkColor*(1.+.19*grit),tread);
     tint*=1.+braid*(.316*land-.537*binding-.439*exp(-sq(split/.037)));
     palmRubber=.173*tread+.827*cell;
     gloss=.363+.116*palmRubber;spec=.082+.04*cell;
   }else if(abs(o.clothWidth-5.32)<.005&&pos.y<79.){
     let x=uv.x/5.32;let y=uv.y/4.26;
     let hem=min(min(x,1.-x),min(y,1.-y));
     let split=min(abs(y-.355-.102*x),abs(.71-.285*x-y)+smoothstep(.326,.61,x));
     let cut=max(.0,min(hem-.052,split-.026));
     let pad=smoothstep(.0,.041,cut);
     let ribs=sin(24.3*(uv.y-.043*uv.x*uv.x+.214*uv.x));
     let cells=pow(max(0.,ribs),.57)*pad*braid;
     tint*=1.-pad*.207+.19*cells;
     N=normalize(N+.068*pad*weft*braid*ribs);
     gloss=.306+.098*cells;spec=.057;
   }
   // Flatlock the ventilated inset to the sleeve. The stitch runs
   // with the diamond, widening towards the armpit. Use physical
   // spacing so each loop stretches with the bias grain.
   if((o.joint==21u||o.joint==43u)&&o.clothWidth== -1.){
     let margin=abs(uv.x+.075*uv.y)-1.76-.446*uv.y-.72*scene.range.z;
     let seam=abs(margin);
     let fine=1.-smoothstep(.052,.192,patternFootprint);
     let tooth=sin(uv.y*22.1+.74*cos(margin*22.));
     let warp=exp(-sq((seam-.126)/.049));
     let weave=exp(-sq((margin-.098*tooth)/.044));
     let tape=1.-smoothstep(.172,.214,seam);
     let groove=exp(-sq(margin/.047));
     tint*=.977+.137*(1.-smoothstep(.0,.16,margin))-.24*tape-.315*groove;
     tint+=vec3f(.032,.057,.065)*(warp+.371*weave)*fine;
     N=normalize(N+weft*sign(margin)*(.137*warp-.209*groove)*fine);
   }
   tint*=foldColor*(1.+braid*(.104*shadowLine+.116*rim-.31*body)+yarn*(.175*crossing+.183*grit));
 }
 }
 if(sensor==1.){tint=vec3f(.55,.52,.47);wrap=.09;spec=.09;gloss=.3;emit=0.;}
 if(sensor==2.){return vec4f(traceRim(normalize(o.n)*.5+.5,lipGuide),1.);}
 let NL=dot(N,L);let NV=max(0.,dot(N,V));var light=1.;
 if((m>=16 && m<=21)||(m==2&&pos.y>90.&&pos.y<141.&&abs(pos.x)>9.)){
   let plane=select(-smoothN,smoothN,dot(smoothN,N)>0.);
   light=panelShadow(o.w,normalize(mix(select(-o.n,o.n,front),plane,.55)),o.pos.xy,false);
 }else{light=shadow(o.w,N);}
 if(m==1){
   // Sample across the key on the tangent plane. World-X offsets used to
   // dive through the cheek when the head turned into profile.
   let axis=cross(N,L);
   let across=axis*inverseSqrt(max(.04,dot(axis,axis)))*.214;
   light=.52*light+.24*shadow(o.w+across,N)+.24*shadow(o.w-across,N);
 }
 let soft=clamp((NL+wrap)/(1.+wrap),0.,1.);
 let fres=pow(1.-NV,4.);
 let edge=pow(1.-NV,2.65);
 let base=pow(max(tint,vec3f(.001)),vec3f(2.2));
 let key=mix(vec3f(1.18,1.01,.865),vec3f(.53,.79,1.3),cool);
 let bounce=mix(vec3f(.61,.755,1.),vec3f(1.3,.34,.13),cool);
 let rim=normalize(vec3f(.76,.54,-.75));
 let wrapL=pow(max(dot(N,rim),0.),2.4);
 let lit=select(.23+light*.77,.58+light*.42,(m==1||m==2)&&sensor==0.);
 let ambient=vec3f(.098,.107,.131)+bounce*(.095+.13*N.y+.088*max(0.,-NL));
 var color=base*(ambient+soft*key*1.18*lit+wrapL*bounce*.62)*ao;
 let power=exp2(3.6+7.9*gloss);
 let reflection=pow(max(dot(N,H),0.),power)*spec;
 color+=key*reflection*lit*(.55+fres)*smoothstep(-.1,.22,NL);
 color+=bounce*(wrapL*(.126+.58*edge)+fres*.069)*select(.89,.43,m==1);
 color+=vec3f(1.,.59,.31)*pow(max(0.,dot(N,normalize(vec3f(-1.,.2,-1.)))),4.)*(.09+.25*edge);
 color+=base*emit+glint;
 if(m==1){color+=vec3f(.021,.005,.003)*(1.-soft)*lit;}
 if(cinema>0. && m!=3){
   let skin=m==1||m==2;
   let keyColor=vec3f(1.045,.935,.856);
   let sky=vec3f(.371,.483,.61);
   let amber=vec3f(1.292,.576,.269);
   let cyan=normalize(vec3f(.94,.126,-.423));
   let practical=normalize(vec3f(-.87,.35,-.32));
   let coat=pow(max(dot(N,cyan),0.),2.);
   let recede=pow(max(dot(N,practical),0.),2.6);
   let passing=exp(-sq((o.w.y*.54+o.w.x-86.-16.*sin(scene.night.y*.735))/4.));
   let transmitter=normalize(vec3f(.82,-.16,.61));
   let signal=pow(max(dot(N,transmitter),0.),2.)*(.013+pulse*(.075+.074*passing));
   let occ=select(.072+.928*light,.311+.689*light,skin);
   let T=clamp(vec3f(NL)+vec3f(.51,.32,.25),vec3f(0.),vec3f(1.66))/vec3f(1.51,1.32,1.25);
   let transmit=select(vec3f(soft),T,skin);
   let env=vec3f(.028,.041,.057)+sky*(.054+.067*max(0.,N.y)+.24*max(0.,N.x));
   // Soft daylight on the side opposite the low sun, plus light
   // returned by the pale apron. The second source wraps around
   // the cheek and reaches the socket without lifting the pupils.
   let windowLight=normalize(vec3f(.718,.411,.687));
   let falloff=clamp((dot(N,windowLight)+.317)/1.317,0.,1.);
   let reflected=vec3f(.928,.99,1.074)*falloff*(.165-.095*max(0.,NL));
   let deck=vec3f(.09,.069,.054)*max(0.,.271-N.y);
   let diffuse=env+reflected+deck+keyColor*occ*transmit*1.076+sky*coat*.691+amber*(signal+recede*.31);
   var beauty=base*diffuse*ao;
   let broad=pow(max(0.,dot(N,H)),17.)*.048;
   let varnish=pow(max(0.,dot(N,H)),230.)*(.082+.083*micro.y);
   let lid=select(0.,eyelid(pos.x)*exp(-sq((abs(pos.x)-3.)/1.2)-sq((pos.y-161.43)/.54)),m==1);
   let oil=select(0.,broad+varnish,skin);
   beauty+=keyColor*(reflection*.83+oil)*(1.-.93*lid)*occ*smoothstep(-.1,.32,NL);
   beauty+=sky*(coat*(.20+.72*edge)+.084*fres);
   beauty+=amber*(recede*(.056+.39*edge)+signal*(.02+.21*edge));
   beauty+=amber*pow(max(0.,dot(N,normalize(V+transmitter))),83.)*signal*.29;
   if(m==4||m==6||m==8){
     let R=reflect(-V,N);
     let panel=panelLight(R,L,vec2f(.147,.411));
     let aperture=panelLight(R,cyan,vec2f(.084,.64));
     let marks=smoothstep(.68,.92,noise(sampleP*vec2f(32.,3.)+noise(sampleP*2.)));
     let chip=clamp(marks*(pores-.49),0.,1.);
     let wear=1.-chip*.54;
     beauty*=wear;
     let shell=select(.053,.35,m==4);
     beauty+=shell*(sky*aperture.y*1.55+keyColor*(panel.x*.37+panel.y*.62)*occ);
     beauty+=chip*.076*pow(max(dot(N,H),0.),2.);
   }
   if(skin){
     let diffusion=exp(-sq((NL+.02)/.38));
     beauty+=vec3f(.041,.0043,.002)*diffusion*(.36+.64*occ);
     let box=pow(max(0.,dot(N,normalize(V+windowLight))),46.)*falloff;
     beauty+=vec3f(.005,.0021,.0018)+vec3f(.033,.036,.041)*box*(1.-lid)*ao;
   }
   color=beauty+base*emit;
 }
 if((m==1||m==2) && sensor==0.){
   // Surface radiance and warm transmitted light are evaluated separately.
   // The broad lobe models transport across the light-to-shadow boundary.
   let softTerm=vec3f(.455,.288,.228);
   let broad=clamp((vec3f(NL)+softTerm)/(1.+softTerm),vec3f(0.),vec3f(1.));
   let terminator=exp(-sq((NL+.095)/.414));
   let redScatter=vec3f(.99,.372,.203);
   let source=mix(key,vec3f(1.045,.935,.856),cinema);
   let thickness=mix(.052,.11,cheekTone)+vermilion*.26;
   let ear=cartilage*(1.-.46*reverse);
   let ala=exp(-sq((pos.y-156.96)/.64)-sq((abs(pos.x)-.96)/.61))*smoothstep(7.7,9.,pos.z);
   let backGlow=pow(max(.0,dot(-V,L)),2.4);
   let red=redScatter*source*mix(.28,1.,light);
   if(m==1){
     // Vary oil with local anatomy. Keep the sheen tied to the moving
     // softbox, and the broad red transmission below it.
     let region=smoothstep(4.6,8.,pos.z);
     let ridge=exp(-sq(pos.x/1.02)-sq((pos.y-158.67)/2.33));
     let zygoma=exp(-sq((abs(pos.x)-4.14)/1.73)-sq((pos.y-158.72)/1.13));
     let oil=region*(.52*ridge+.34*zygoma)*(.85+.3*pores);
     let shine=pow(max(0.,dot(N,H)),66.)+.47*pow(max(0.,dot(N,H)),219.);
     color+=source*oil*shine*.119*light*ao*smoothstep(.03,.47,NL);
     color*=1.-.104*region*(1.-light)*smoothstep(-.33,.51,NL);
   }
   color+=base*(broad-soft)*lit*source*(1.-cinema)*.91;
   color+=red*(thickness*.35*terminator+.034*ala);
   color+=source*vec3f(1.,.208,.08)*backGlow*(.049*pow(1.-NV,2.)+.237*ear+.112*ala+.068*vermilion);
   color*=1.-.066*ear;
   color+=.025*ear*pow(max(0.,dot(N,H)),54.)*source*light;
   if(ear>0.){
     let grain=dermis(pos*31.67)-.49;
     let rough=dermis(pos*3.2)-.51;
     let thin=smoothstep(.548,.94,cartilage)*smoothstep(157.619,158.971,pos.y);
     let glow=pow(max(0.,dot(-N,L)),1.71);
     color+=vec3f(.139,.023,.008)*thin*glow*(.71+rough*.46)*light;
     color*=1.+ear*(.082*grain+.046*rough);
   }
   if((m==2||o.mat==11)&&abs(pos.x)<5.9&&pos.y>145.){
     // Contact under the mandible and ambient occlusion in the collar.
     let boundary=select(1.,smoothstep(.916,1.139,uv.y),o.mat==11);
     let throat=(1.-smoothstep(4.2,5.7,abs(pos.x)))*boundary;
     let shade=exp(-sq((pos.y-153.47+2.61*smoothstep(.17,5.5,pos.z))/2.113))*smoothstep(-1.76,1.15,pos.z);
     let shadowBand=.035*shade;
     // Warm indirect from the neck and the collar illuminates the
     // underside at grazing angles, even when the key is behind her.
     let down=max(0.,-dot(N,scene.bones[2][1].xyz));
     let bounceBack=vec3f(.095,.082,.086)*down*shade;
     color+=throat*bounceBack*base*(.639+.361*light);
     let gasket=.122*exp(-sq((pos.y-147.79)/1.025));
     color*=1.-throat*(shadowBand+gasket)*vec3f(.9,1.,1.05);
   }
   if(m==2&&pos.y>90.&&pos.y<141.&&abs(pos.x)>9.){
     // Recover the original sleeve, strap and gauntlet paths from the
     // same cylinder as the arm loft. Integrate the part of the
     // hemisphere lost to each raised rim, then soften direct light
     // across its penumbra. The skin bends and twists with this chart.
     // Restrict the cool kick to incidence near the silhouette.
     // High-frequency detail stays on the reflective surface.
     let nl=max(dot(N,L),0.);
     let nh=max(dot(N,H),0.);
     let epidermis=dermis(pos*3.14)*.32+.823;
     let oil=pow(nh,23.)*.027+pow(nh,113.)*.044;
     let softEdge=pow(1.-NV,1.79);
     let coolWeight=smoothstep(.093,.781,dot(N,rim));
     let edgeWeight=.894+.106*softEdge;
     let sun=smoothstep(.021,.397,nl);
     let absorb=.144*(1.-light)*sun;
     if(cinema<.5){
       let back=pow(max(0.,dot(N,normalize(vec3f(-1.,.2,-1.)))),4.);
       color-=bounce*coolWeight*(wrapL*(.083+.257*edge)+.033*fres)+
          vec3f(1.,.59,.31)*back*(.061+.16*edge);
       color*=vec3f(1.,.998,1.002)*(.98-absorb)*edgeWeight;
       color=max(color,vec3f(.004));
     }
     color+=source*oil*light*sun*epidermis*(.68+.32*ao);
     let f=cos(6.2831853*uv.x);
     let r=sin(6.2831853*uv.x);
     let h=100.*uv.y;
     let upper=128.29+1.45*r-.72*f-h;
     let middle=h-121.165-1.58*r;
     // Match the swept gauntlet hem including the shorter inside
     // edge. Its shadow must stay on that hem as the wrist turns.
     let hem=1.948*r-.771*sq(max(0.,f));
     let lower=h-96.57-hem;
     let d=max(vec3f(upper,abs(middle)-.676,lower)*vec3f(.893,.804,.855),vec3f(0.));
     let b=vec3f(.318,.193,.436);
     let form=d*inverseSqrt(d*d+b*b);
     let ax=-orient*normalize(knotFlow+vec3f(1.e-8));
     let radial=orient*normalize(seamFlow+vec3f(1.e-8));
     let relative=dot(ax,L)*vec3f(1.,-sign(middle),-1.)+
       dot(radial,L)*vec3f(-.045*(1.45*f+.72*r),sign(middle)*.075*f,.0474*(1.948*f+1.542*max(0.,f)*r));
     let horizon=(b*relative-max(0.,NL)*d)*inverseSqrt(d*d+b*b);
     let edgeLight=smoothstep(vec3f(-.18),vec3f(.33),horizon);
     let falloff=1.-smoothstep(.29*b,5.*b,d);
     let obscured=.316*dot(1.-form,vec3f(1.,.92,1.))+
       .411*dot(edgeLight,falloff)*light*smoothstep(-.03,.36,NL);
     color*=1.-min(.67,obscured)*vec3f(.765,.932,.988);
   }
   if(vermilion>.002){
     // Wet lower lip. Two light cards break up across the vertical lip lines.
     let uvp=uv*1254.;
     let lower=smoothstep(1018.,1043.,uvp.y);
     let R=reflect(-V,N);
     let strip=panelLight(R,normalize(L+V*.63),vec2f(.439,.114));
     let strip2=panelLight(R,vec3f(.61,.57,.47),vec2f(.334,.088));
     let damp=.404+.638*noise(uvp*vec2f(.44,.125));
     let softbox=panelLight(R,vec3f(-.36,.33,1.),vec2f(.496,.213));
     let glossLight=source*(.185*strip.x+.136*strip.y)*lit+vec3f(.69,.81,1.)*(.133*strip2.x+.068*strip2.y+.082*softbox.x+.062*softbox.y);
     let gain=select(.307+.788*lower,.135+.510*lower,scene.lipBorder[0].w>.5);
     color+=glossLight*vermilion*damp*gain;
     color+=vec3f(.047,.009,.012)*vermilion*(.43+.57*lit)*(.3+.7*lower);
   }
 }
 if(m==25&&sensor==0.){
   let R=reflect(-V,N);
   let X=normalize(orient*seamFlow+vec3f(1.e-7));
   let coat=smoothstep(.0,.12,min(uv.x,1.-uv.x))*smoothstep(.0,.12,uv.y)*smoothstep(-.5,.5,o.uv.z);
   let blur=.033+.077*(1.-coat)+.66*sqrt(slopeEnergy);
   let strip=card(R,o.w,o.w+L*177.,vec2f(.224,.652),blur,.039*X);
   let soft=card(R,o.w,vec3f(-113.,142.,103.),vec2f(.139,.812),blur,.063*X);
   let sun=card(R,o.w,vec3f(146.,123.,84.),vec2f(.072,.598),blur,.037*X);
   let fill=card(R,o.w,vec3f(20.,262.,41.),vec2f(.788,.374),.11+blur,.097*X);
   let fresnel=.044+.448*pow(1.-NV,4.);
   let vis=returnLight(o.w,N,R,.18).a;
   let boxes=vec3f(1.,.963,.903)*(10.6*strip*lit+4.49*sun)
       +vec3f(.828,.916,1.)*(5.44*soft+2.43*fill);
   let horizon=card(R,o.w,vec3f(95.,59.,147.),vec2f(.124,.61),blur+.03,.052*X);
   let fineLine=card(R,o.w,vec3f(-41.,167.,28.),vec2f(.031,.558),blur,.035*X);
   let floorGlow=card(R,o.w,vec3f(123.,4.,124.),vec2f(.128,.542),.066+blur,.027*X);
   let sky=.233+.577*smoothstep(-.58,.74,R.y)+4.11*horizon+6.7*fineLine+3.796*floorGlow;
   color+=coat*fresnel*(boxes+vec3f(sky))*mix(.21,1.,vis);
   color+=vec3f(.058,.013,.01)*exp(-sq((NL+.111)/.449));
 }
 if(m>=16 && m<=21 && sensor==0.){
   let coat=m==17;let alloy=m==19;let pearl=m==18;
   let satin=m==16;let textile=m==21||satin;
   let detail=1.-smoothstep(.042,.18,footprint);
   let grain=(noise(vec2f(pos.x*11.7+pos.z*14.81,pos.y*9.27))-.5)*detail;
   let compression=clamp(o.uv.z,0.,1.);
   let shadowGap=1.-smoothstep(.21,5.81,abs(pos.x));
   let thigh=smoothstep(45.,74.5,pos.y)*(1.-smoothstep(85.9,96.6,pos.y));
   // The knit between the legs sees less of the studio. Let the
   // forward-facing cloth recover sky as it clears the inner seam.
   let away=smoothstep(1.7,7.23,abs(pos.z));
   let innerOcclusion=1.-thigh*shadowGap*(.382-.291*away);
   let reflectedOcclusion=(.104+.896*light)*innerOcclusion;
   let twill=coat&&abs(o.clothWidth-10.3)<.01;
   var rough=.537;
   if(satin){rough=.272+.093*compression+.021*(1.-detail);}
   if(coat){rough=.156+.138*compression;}
   if(twill){rough=0.418+.096*compression-.034*smoothstep(1.032,1.261,surfaceRatio);}
   if(coat&&abs(o.clothWidth-14.56)<.005&&scene.range.z<.5){rough=.296+.086*compression;}
   if(coat&&scene.range.z<.5){
     if(twill){rough+=.073*(1.-smoothstep(.179,.239,o.c.g));}
     else if(o.clothWidth>0. && abs(o.clothWidth-14.56)>.005){
       rough=.243+.079*compression+.06*(1.-smoothstep(1.36,6.63,abs(o.clothWidth-11.48)));
     }
   }
   if(pearl){rough=.255;}
   if(alloy){rough=select(.201,select(.163,.234,o.joint==47u),machined);}
   if(m==21){rough=.582-.209*palmRubber;}
   if(scene.range.z>.5){if(satin){rough=.547;}if(pearl){rough=.37;}}
   rough+=grain*.053+.034*(dermis(pos*2.28)-.5)+.034*(1.-smoothstep(.49,.98,surfaceRatio))-.013*smoothstep(1.07,1.62,surfaceRatio);
   // The deep return between the legs is brushed knit. A scuffed
   // inseam reflects a wider cone than the unbroken side panels.
   let lining=smoothstep(28.,77.,pos.y)*(1.-smoothstep(93.,104.,pos.y))*(1.-smoothstep(1.89,7.861,abs(pos.x)));
   // Along the bias the stretch lining is combed smooth by tension.
   // Keep the brushed return through the inside edge.
   let facing=(1.-scene.range.z)*(1.-smoothstep(-8.,-.67,pos.z))*smoothstep(67.,89.,pos.y)*(1.-smoothstep(99.,115.3,pos.y))*(1.-lining*.782);
   // Pilot's continuous stretch weave reverses at the back fork.
   // The bias-cut yarn broadens the long vertical strip reflections.
   let flexWeave=select(0.,(1.-scene.range.z)*smoothstep(64.,84.,pos.y)*(1.-smoothstep(102.,111.,pos.y))*(1.-smoothstep(-7.,-2.41,pos.z)),satin&&o.clothWidth== -1.);
   if(satin){rough+=.137*lining-.042*facing+.146*flexWeave;}
   rough=sqrt(sqrt(sq(sq(rough))+slopeEnergy));
   let tangent=normalize(knotFlow-N*dot(knotFlow,N)+vec3f(.000001));
   let nh=max(0.,dot(N,H));
   let strand=dot(H,tangent);
   let width=select(.35,.214,satin);
   let broad=exp(-sq(strand/(.91*width))-sq(dot(cross(tangent,N),H)/(1.64*width)));
   let yarnColor=mix(bounce,vec3f(.23,.92,1.04),.37);
   let edgeGlow=pow(1.-NV,3.1);
   let velvet=pow(clamp(1.-nh*nh,0.,1.),1.088)*.119;
   // Two fibre directions. The facing weft appears first, with a second
   // broader reflection along the warp. Stretch combs the filaments.
   let spun=normalize(cross(tangent,N)+vec3f(.000001));
   let compress=clamp(compression+.36*(1.-surfaceRatio),0.,1.);
   let nap=mix(.169,.244,compress);
   let warpSpec=exp(-sq(strand/nap)-sq(dot(spun,H)/.428));
   let weftSpec=exp(-sq(dot(spun,H)/.13)-sq(strand/.336));
   let sheen=mix(vec3f(.101,.511,.64),vec3f(.407,.692,.89),edgeGlow);
   let satiny=vec3f(.464,.926,1.051)*warpSpec+vec3f(.739,.81,.943)*weftSpec*.471;
   // The dense warp has a shallow highlight. It follows the pattern
   // grain on a bias cut, including along the seat and outside thigh.
   let B=cross(tangent,N);
   let leaf=normalize(mix(tangent,B,.176)+vec3f(.0000001));
   let ev=dot(leaf,V);
   let el=dot(leaf,L);
   let threadR=sqrt(max(.0,(1.-ev*ev)*(1.-el*el)))-ev*el;
   let napGlow=pow(max(.0,threadR),12.)*(.136+.864*nh*nh)*smoothstep(-.07,.31,NL);
   let fabricTint=vec3f(.64,.956,1.067);
   let fiber=(broad*key*.039+velvet*yarnColor*.348+satiny*.057*key+fabricTint*napGlow*.087)*reflectedOcclusion;
   let pearlTint=mix(base,base*vec3f(.81,1.,1.147),edge);
   let layers=mix(base,base*vec3f(.416,1.72,1.63)+vec3f(.001,.008,.012),edgeGlow);
   let substrate=select(layers,pearlTint,pearl);
   let spread=select(select(select(.011,.219,m==21),0.235,twill),.119+.067*compress+.132*lining-.035*facing+.112*flexWeave,satin);
   let axis=select(spun,tangent,alloy);
   let helix=normalize(spun+.41*sign(pos.x)*tangent+vec3f(.00001));
   let varnish=lacquer(o.w,N,V,L,rough,cinema,reflectedOcclusion,select(substrate,base,machined),select(axis,helix,twill)*spread,machined);
   let under=color;
   if(coat){
     let flake=.048+.091*edgeGlow;
     let halfShade=pow(clamp(dot(H,V),0.,1.),4.);
     let interference=mix(vec3f(.122,.257,.748),vec3f(.019,.448,.346),halfShade);
     let clear=mix(vec3f(.714,.802,1.142),vec3f(.962,1.036,.987),halfShade);
     let coated=.93*varnish*clear+.174*under+(.054*napGlow*sheen+(flake+.047)*broad*interference)*reflectedOcclusion;
     color=mix(coated,.916*varnish+.21*under+flake*broad*vec3f(.027,.338,.309)*reflectedOcclusion,scene.range.z);
     if(twill){
       // Share the specular energy between a broad warp response
       // and the directional reflection of the laminated surface.
       let striation=smoothstep(.043,.55,NL)*pow(max(.0,threadR),3.652);
       let spool=mix(fabricTint,vec3f(.661,.923,.991),smoothstep(-.16,.71,dot(spun,H)));
       let ribbon=spool*(.046*striation+.0057*velvet)*reflectedOcclusion;
       let facing=under*.873+fiber*0.144+ribbon+(.013+0.157*edgeGlow)*sheen*edgeGlow;
       let sheenMix=0.353+0.314*edgeGlow;
       color=mix(facing,coated,sheenMix);
     }
   }else if(pearl){
     color=.407*under+.68*varnish+edgeGlow*vec3f(.084,.146,.185);
   }else if(alloy){
     let metalTint=mix(vec3f(.126),tint,.83);
     color=.47*under+metalTint*(varnish*1.11+.17*broad*reflectedOcclusion+.029);
     if(machined){color=varnish+select(.242,.307,o.joint==47u)*under;}
   }else if(satin){
     let polish=select(.746+.047*smoothstep(-7.,5.,pos.z)+.088*facing-.193*flexWeave,.11,scene.range.z>.5);
     let luster=mix(vec3f(.939,.934,1.031),vec3f(.764,1.191,1.186),edgeGlow);
     let ink=mix(.94*under,luster*varnish*(1.082+.119*facing),polish);
     let cloth=.861*under+.103*varnish;
     color=mix(ink,cloth,scene.range.z)+fiber*mix(.568+.131*detail+.137*flexWeave,.362,scene.range.z);
   }else if(m==20){
     color=.69*under+.342*varnish;
   }else{
     color=.683*under+(.263+.237*palmRubber)*varnish+.413*fiber*(.872+grain*.36)*(1.-.841*palmRubber);
   }
   if(o.clothWidth>0.){
     let gn=normalize(select(-o.n,o.n,front));
     let axisU=normalize(orient*seamFlow+vec3f(.0000002));
     let axisV=normalize(-orient*knotFlow+vec3f(.0000002));
     color=lockStitch(color,base,gn,axisU,axisV,V,L,lit,key,bounce,uv,duvdx,duvdy,o.clothWidth,m);
   }
   if(o.clothWidth< -4.5){
     let gn=normalize(select(-o.n,o.n,front));
     let X=normalize(orient*seamFlow+vec3f(.0000002));
     let Y=normalize(-orient*knotFlow+vec3f(.0000002));
     let slope=.555*cos(.637*uv.y)+.12;
     let line=uv.x-6.18+.872*sin(uv.y*.637)+.12*uv.y;
     if(line>.0&&line<.641){
       color=lockStitch(color,base,gn,normalize(X+slope*Y),normalize(Y-slope*X),V,L,lit,key,bounce,vec2f(line,uv.y*1.14),duvdx,duvdy,2.86,m);
     }
   }
   // A sole a few millimetres above the deck receives little
   // skylight. Cap the blue fill in the gap under the toe and heel.
   if(pos.y<21.&&o.w.y<9.&&scene.forward.w>0.){
     let downward=smoothstep(-.21,.819,-N.y);
     let gap=max(0.,o.w.y);
     color*=(1.-.464*exp(-gap*1.351))*(1.-downward*(.529*exp(-gap*.209)+.263*exp(-gap*1.48)));
   }
   color*=innerOcclusion;
 }
 if(sensor==0.&&(m==1||m==2||(m>=16&&m<=21))){
   let normal=normalize(select(-o.n,o.n,front));
   let spill=returnDiffuse(o.w,normal);
   let pale=select(0.,1.,m==1||m==2);
   let cel=clamp(spill.a-.053,0.,1.);
   let gap=1.-mix(.537,.401,pale)*cel*(1.-.512*soft*light);
   let bounced=spill.rgb*(base*0.33+vec3f(.023,.024,.028))*1.183;
   color=color*gap+bounced;
 }
 if(outfit&&sensor==0.&&((o.joint>=5u&&o.joint<=19u)||(o.joint>=27u&&o.joint<=41u))){
   color*=fingerLight(o.w,N,L,o.joint,m==2||m==25);
 }
 if(scene.stage.w>0.){
 let delta=scene.bones[55][3].xyz-o.w;
 color+=scene.stage.w*vec3f(.09,.72,1.)*(base+.075)*max(dot(N,normalize(delta)),0.)*230./(25.+dot(delta,delta));
 }
 // Height controls the filter footprint on the floor. Store incident
 // radiance in linear space, before the camera response and lens bloom.
 if(scene.eye.w<0.){
   let h=max(0.,o.w.y);
   let weight=1.-smoothstep(33.,61.,h);
   return vec4f(clamp(color,vec3f(0.),vec3f(3.))*weight,(1.-h/72.)*weight);
 }
 let encoded=finish(color*bright,o.pos.xy);
 // The resolved colour target is private to the camera pass. Store the
 // skin coverage in alpha, leaving hair, corneas, teeth and fabric opaque.
 return vec4f(traceRim(encoded.rgb,lipGuide),mix(1.-diffusionMask,1.,lipGuide.y));
}
fn traceRim(col:vec3f,coverage:vec2f)->vec3f{
 let line=mix(col,vec3f(.054,.073,.082),coverage.y*.69);
 return mix(line,vec3f(.58,1.,.898),coverage.x*.96);
}
@vertex fn back(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
 let p=array(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));return vec4f(p[i],.999999,1.);
}
// A high valley beyond an aircraft hangar. Radiance is shared between
// primary rays, enamelled panels, corneal highlights and the concrete floor.
@group(0) @binding(42) var blocks:texture_2d_array<f32>;
@group(0) @binding(43) var skylineSampler:sampler;

fn deckUV(p:vec3f,ray:vec3f,r:f32)->vec2f{
 let u=p.xz/r;
 let d=ray*inverseSqrt(max(1.e-7,dot(ray.xz,ray.xz)));
 let x=dot(u,d.xz);
 let t=sqrt(max(.0,1.-dot(u,u)+x*x))-x;
 let hit=u+d.xz*t;
 let turn=atan2(hit.x,select(-hit.y,1.e-6,dot(hit,hit)<1.e-9));
 return vec2f(.5+turn*.159154943,.5-((p.y-111.)/r+d.y*t)*1.27323954);
}
fn airstrip(eye:vec3f,ray:vec3f,b:vec2f,blur:f32)->vec3f{
 // Project concrete pours and piano-key markings onto the same plane
 // as the boots. The far apron meets the control tower at 180 metres.
 let dist=clamp(eye.y/max(.0001,-ray.y),0.,23500.);
 let q=eye.xz+ray.xz*dist;
 let t=clamp(-q.y,0.,18000.);
 let moire=1.-smoothstep(2450.,10200.,dist);
 let shift=max(.9,exp2(blur)*.000491*dist);
 let edge=shift*clamp(dist/max(.001,eye.y),1.,22.);
 let hot=exp(-sq((b.x-.592)/.029));
 let clean=noise(q*vec2f(.0032,.0016));
 let seam=ribs(q.x-176.,331.,.69,shift)*min(1.,2./shift);
 let joints=ribs(q.y+121.,272.,.81,edge*.332)*min(1.,4./edge);
 let paving=noise(vec2f(floor((q.x-176.)/331.),floor((q.y+121.)/272.)));
 let apron=mix(vec3f(.159,.163,.177),vec3f(.115,.131,.147),smoothstep(1380.,8100.,t));
 let threshold=glassFrame(t-1834.,12.,edge*.33);
 let guide=glassFrame(q.x+387.,4.,shift)*ribs(q.y+212.,164.,48.,edge*.412);
 let fleck=(noise(q*.076)-.5)*.085/(1.+shift);
 let shaft=glassFrame(q.x+.61*q.y+171.,543.,29.);
 let spill=exp(-sq((q.x*.62+330.)/835.));
 let lead=1.-smoothstep(1243.,1752.,t);
 let grass=glassFrame(t-6100.,1490.,edge);
 let lane=glassFrame(t-9620.,1770.,edge);
 let line=glassFrame(t-7770.,57.,max(3.,edge*.26));
 let paint=glassFrame(t-9370.,101.,edge*.67)*ribs(q.x,3781.,1141.,shift);
 let cat=glassFrame(t-11630.,473.,edge);
 let lamp=glassFrame(t-7604.,24.,max(3.,edge*.136))*ribs(q.x-61.,914.,4.,shift*.561);
 let mist=.063+.937*smoothstep(3112.,20760.,dist);
 let sky=vec3f(.58,.471,.413);
 var c=apron*(.87+clean*.243+.061*(paving-.5)*moire+fleck-.179*seam-.134*joints);
 c=mix(c,vec3f(.054,.062,.053)+.017*clean,grass);
 c=mix(c,vec3f(.053,.056,.062),lane);
 c+=vec3f(.36,.307,.264)*(.244*cat+.266*line+.761*paint);
 c+=vec3f(.943,.517,.177)*lamp*.431*min(1.,12./shift);
 c=mix(c,vec3f(.263,.164,.087),.57*max(threshold,guide)*moire);
 c+=vec3f(.075,.043,.019)*hot*(1.+.317*clean);
 c=mix(c,c*vec3f(.621,.572,.554)+vec3f(.05,.039,.029)*shaft*spill,lead);
 return c+mist*sky*.127;
}
fn valley(p:vec3f,ray:vec3f,blur:f32)->vec3f{
 let r=deckUV(p,ray,315000.);
 let b=deckUV(p,ray,18010.);
 let sky=textureSampleLevel(blocks,skylineSampler,r,0,blur);
 let tower=textureSampleLevel(blocks,skylineSampler,b,1,blur)*(1.-smoothstep(.531,.573,b.y));
 let haze=sky.rgb*sky.rgb*vec3f(.568,.511,.489)+vec3f(.034,.035,.039)*exp(-sq((r.y-.464)/.088));
 let tarmac=airstrip(p,ray,b,blur);
 let pavement=mix(tarmac,haze,1.-smoothstep(.502-.00019*exp2(blur),.509+.0006*exp2(blur),b.y));
 let light=tower.rgb*tower.rgb*(.483/max(.27,tower.a));
 let c=pavement*(1.-tower.a)+light;
 let axis=normalize(vec3f(.522,.078,-.854));
 let offset=length(normalize(ray)-axis);
 let disk=.005+.001*exp2(blur);
 let core=1.-smoothstep(disk*.42,disk*1.23,offset);
 let glare=.033*exp(-sq(offset/.213))+.091*exp(-sq(offset/.064));
 return c+vec3f(1.,.583,.264)*(1.49*glare+core*.644*min(1.,sq(.009/disk)));
}
fn ribs(x:f32,spacing:f32,halfWidth:f32,aa:f32)->f32{
 let dx=abs(fract(x/spacing+.5)-.5)*spacing;
 return glassFrame(dx,halfWidth,aa)*(1.-smoothstep(spacing*.24,spacing*.54,aa));
}
const hangar=vec3f(1130.,673.,1282.);
fn intercept(eye:vec3f,d:vec3f)->vec3f{
 let signDir=select(vec3f(-1.),vec3f(1.),d>=vec3f(0.));
 return (hangar-signDir*eye)/max(abs(d),vec3f(.00001));
}
// Integrate the projected area of each opening separately. On rough
// surfaces a reflection extends across the corner of a room, and taking
// just the nearest wall gives a hard line across the polished concrete.
fn throughGlass(local:vec3f,ray:vec3f,blur:f32)->vec3f{
 let p=local+vec3f(0.,0.,scene.walk.x);
 let cone=.0047*exp2(blur);
 let dz=max(.001,-ray.z);
 let tx=(hangar.x-select(-p.x,p.x,ray.x>=0.))/max(.001,abs(ray.x));
 let tz=(p.z+hangar.z)/dz;
 let side=p+ray*tx;
 let front=p+ray*tz;
 let edge=3.+tz*cone;
 let outside=glassFrame(front.x-58.,830.,edge)*
    glassFrame(front.y-235.,236.,edge)*smoothstep(.071,.286,-ray.z);
 let width=4.+tx*cone;
 let band=glassFrame(side.y-288.,130.,width);
 let window=glassFrame(side.z+142.,887.,width)*smoothstep(.078,.31,abs(ray.x));
 let sash=1.-ribs(side.z+17.,248.,8.,width);
 let sideLight=window*band*sash;
 let ceilingDist=(hangar.y-p.y)/max(.018,ray.y);
 let overhead=p+ray*ceilingDist;
 let bars=ribs(overhead.x-111.,437.,13.,ceilingDist*cone);
 let pool=smoothstep(.412,.81,ray.y);
 let panel=pool*(.011+.009*bars)*glassFrame(overhead.x,hangar.x,180.);
 let ground=vec3f(.041,.045,.057)*max(0.,-ray.y);
 let light=outside+.572*sideLight;
 var c=vec3f(.014,.019,.024)+vec3f(panel)+ground;
 if(light>.0001){c+=valley(p,ray,blur)*light;}
 return c;
}
fn rafters(q:vec2f,aa:f32)->vec3f{
 let v=vec2f(q.x,q.y-95.);
 let p=abs(fract((v.x+108.)/437.)-.5)*437.;
 let frame=glassFrame(p,13.,aa);
 let bar=ribs(v.y,262.,4.,aa);
 let trough=ribs(v.x,31.,.62,aa);
 let oblique=1.+.27*cos(.013*q.x);
 var c=vec3f(.026,.032,.041)*oblique*(1.-.73*frame-.221*bar-.217*trough);
 let led=glassFrame(p-44.,2.08,aa)*ribs(v.y-73.,262.,91.,aa);
 return max(c,vec3f(.003))+vec3f(.649,.537,.426)*led*min(1.,5./aa);
}
fn hangarPaint(p:vec2f,spread:f32)->vec4f{
 let lod=clamp(log2(max(1.,spread*.85)),.16,4.73);
 let s=textureSampleLevel(blocks,skylineSampler,p/vec2f(6144.,768.),1,lod);
 return vec4f(s.rgb*s.rgb*(.481/max(.31,s.a)),s.a);
}
fn hangarShell(eye:vec3f,ray:vec3f,cone:f32)->vec4f{
 let t=intercept(eye,ray);
 let len=min(t.x,t.z);
 let roof=ray.y>0.&&t.y<len;
 let w=eye+ray*select(len,t.y,roof);
 let aa=max(.27,cone*select(len,t.y,roof));
 if(roof){return vec4f(rafters(w.xz,aa),t.y);}
 let side=t.x<t.z;
 let front=!side&&ray.z<0.;
 let u=select(w.x,w.z,side);
 let y=w.y;
 let p=vec2f(u,y);
 let light=vec3f(.871,.727,.569);
 let fog=exp(-sq((y-198.)/273.));
 let apron=exp(-sq((w.z+1164.)/473.));
 let high=ribs(u,9.73,2.41,aa);
 let fluted=ribs(u,17.13,2.17,aa);
 let panel=ribs(u-23.,122.,1.23,aa);
 let post=ribs(u+17.,496.,11.,aa);
 let rim=ribs(u+26.,496.,1.86,aa);
 let lum=.224+.564*fog+.453*apron;
 var wall=vec3f(.033,.043,.055)*lum;
 wall*=.963+.121*(noise(p*.013)-.4)-.109*fluted-.361*panel-.603*post-.267*high;
 wall+=light*.062*rim*(.18+.74*fog);
 let sill=glassFrame(y-532.,42.,aa);
 let cladding=ribs(u-32.,114.,4.28,aa);
 let glass=.137+.091*noise(vec2f(floor((u+28.)/114.),8.9));
 let sky=vec3f(.661,.815,.926)*glass*(.754+.281*smoothstep(490.,578.,y));
 let sash=ribs(u+25.,38.,1.91,aa);
 let clerestory=sill*(1.-cladding)*(1.-.552*sash);
 wall+=sky*clerestory;
 wall*=1.-.68*glassFrame(y-477.,8.2,aa);
 wall+=light*glassFrame(y-483.,1.58,aa)*.18;
 var solid=1.;
 let strip=vec2f(1180.-w.x,756.-y);
 if(front||side){
   let q=u-58.;
   var g=glassFrame(q,830.,aa)*(1.-smoothstep(471.-aa,471.+aa,y));
   let jamb=abs(q)-836.;
   if(side){
     let stud=ribs(u+17.,248.,6.2,aa);
     let fin=ribs(u+17.,62.,1.35,aa);
     let mullion=glassFrame(y-331.,2.65,aa);
     g=glassFrame(y-288.,130.,aa)*glassFrame(u+142.,887.,aa)*(1.-stud)*(1.-.283*fin)*(1.-.713*mullion);
     if(y<188.){
       let tex=hangarPaint(vec2f(4340.+w.z,756.-y),aa)*(1.-smoothstep(148.,177.,y));
       wall=wall*(1.-tex.a)+tex.rgb*(.291+.587*apron);
     }
     wall+=light*(.041*glassFrame(y-151.,3.51,aa)+.091*glassFrame(y-161.,2.07,aa));
     wall+=vec3f(.024,.033,.037)*exp(-sq((y-163.)/55.));
   }else{
     if(jamb>-31.&&y<490.){
       let texX=select(2440.,2690.25,w.x>0.);
       let wt=hangarPaint(vec2f(texX+.603*(352.-jamb),756.-.603*y),aa*.712);
       let sheet=wt*smoothstep(-11.,4.,jamb)*(1.-smoothstep(454.,478.,y));
       wall=wall*(1.-sheet.a)+sheet.rgb*vec3f(.449,.428,.394);
     }
     wall*=1.-.82*glassFrame(jamb,13.,aa);
     wall+=light*.229*glassFrame(jamb+4.1,2.97,aa);
     wall+=vec3f(.248,.102,.033)*glassFrame(y-475.,1.44,aa);
   }
   if(g>0.){
     let blur=clamp(log2(max(1.,cone*1567.)),.36,5.);
     let outside=valley(eye,ray,blur);
     let view=select(outside,outside*vec3f(.301,.404,.47)+vec3f(.067,.083,.092),side);
     solid=1.-g;
     wall=mix(wall,view,g);
   }
 }else{
   if(y<301.){
     let pat=hangarPaint(strip,aa);
     let coat=pat*(1.-smoothstep(282.,300.,y));
     let bounce=.341+.314*exp(-sq((w.x-418.)/629.));
     wall=wall*(1.-coat.a)+coat.rgb*bounce;
   }
   // Upper gallery, catching spill from the glazing on the opposite side.
   let reflection=exp(-sq((y-348.)/76.))*(.53+.47*cos(.012*w.x));
   wall+=vec3f(.021,.024,.028)*reflection;
   let upper=glassFrame(y-339.,48.,aa)*(1.-ribs(w.x+6.,137.,5.,aa));
   let room=.14+.56*noise(vec2f(floor((w.x+74.)/137.),3.16));
   wall=mix(wall,vec3f(.084,.086,.087)*room,upper);
   let rail=glassFrame(y-279.,9.,aa);
   wall=mix(wall,vec3f(.014,.019,.024),rail);
   wall+=light*.131*glassFrame(y-285.,1.73,aa);
 }
 // A steel truss crosses the upper windows on a separate plane.
 let axis=select(ray.z,ray.x,side);
 let tr=len-27./max(abs(axis),.01);
 let point=eye+ray*tr;
 let h=point.y-select(394.,479.,front);
 let x=select(point.x,point.z,side);
 if(h> -21.&&h<103.){
   let tint=hangarPaint(vec2f(4340.+x,565.-h),aa);
   let beam=tint*smoothstep(-19.,1.,h)*(1.-smoothstep(82.,102.,h));
   wall=wall*(1.-beam.a)+beam.rgb*.763;
 }
 let shaft=glassFrame(w.x+.601*w.z+.911*y+47.,698.,117.);
 let sunlight=light*(.008+.127*shaft)*exp(-sq((y-121.)/227.))*(1.-apron);
 wall+=sunlight*(1.-.513*post)*(1.-.713*panel)*(.716+.284*fog)*solid;
 // Low light bouncing from the opening onto the nearest bay.
 let lift=exp(-sq((w.z+982.)/483.)-sq((y-162.)/308.));
 wall+=vec3f(.046,.043,.041)*lift*(.83+.17*(1.-fluted))*solid;
 return vec4f(wall*(1.-.463*exp(-max(0.,y)/14.)*solid),len);
}
@group(0) @binding(21) var reflectedFloor:texture_2d<f32>;
fn studioRay(uv:vec2f)->vec3f{
 let F=scene.forward.xyz;
 let vx=vec3f(scene.vp[0].x,scene.vp[1].x,scene.vp[2].x);
 let vy=vec3f(scene.vp[0].y,scene.vp[1].y,scene.vp[2].y);
 let shift=vec2f(dot(vx,F),dot(vy,F));
 let right=vx-shift.x*F;
 let up=vy-shift.y*F;
 let d=vec2f(2.*uv.x-1.,1.-2.*uv.y)+shift;
 return -F+right*d.x/dot(right,right)+up*d.y/dot(up,up);
}
// Weighted contact beneath the heel, arch and tread. Use the sole's
// changing neutral axis at toe off, rather than a flat decal.
fn soleShadow(w:vec3f)->f32{
 let eva=scene.range.z;
 var result=1.;
 for(var j=0u;j<2u;j++){
   let M=scene.bones[61u+j];
   let local=(transpose(M)*vec4f(w-M[3].xyz,0.)).xyz-vec3f(12.5*(2.*f32(j)-1.),-shankRise,0.);
   let z=local.z;
   let ball=vec2f(local.x/(4.35+eva),(z-9.11+1.37*eva)/(4.34+4.2*eva));
   let heel=vec2f(local.x,(z+4.16));
   let arch=vec2f(local.x/6.3,(z-1.39)/11.21);
   let bend=flexSole(vec3f(0.,0.,z),j).y;
   let dist=abs(local.y-bend);
   let h=abs(local.y);
   let x=dot(ball,ball);
   let y=dot(heel,heel);
   let air=exp(-.241*dist);
   let sole=exp(-x*.67)*(.484*air+.399*exp(-dist*1.22));
   let cap=exp(-y/(.968+16.2*eva))*(.552*exp(-h*2.61)+.152*exp(-h*.341));
   let occlusion=.312*exp(-dot(arch,arch)-dist*.144)+.212*exp(-y*.077-h*.236);
   result*=max(.038,1.-occlusion-sole-cap);
 }
 return result;
}
// The mirror camera sees the undersides of the actual raised shoes.
// Increase blur with separation from the floor. Microtexture breaks up
// the distant reflections but leaves the point of contact sharp.
fn brushedReflection(uv:vec2f,pixel:vec2f,world:vec2f,scale:f32,wet:f32,film:f32,slope:vec2f)->vec4f{
 let resolution=scene.stage.xy;
 let base=textureSampleLevel(reflectedFloor,samp,uv,0.);
 // Estimate the footprint on both sides of a silhouette. A binary
 // in/out test at the centre would leave a hard stair-step even when
 // the reflected surface is well away from the contact patch.
 let texel=1.76/resolution;
 var localMax=base.a;
 for(var i=0;i<4;i++){
   let dir=vec2f(f32(2*(i&1)-1),f32((i&2)-1));
   localMax=max(localMax,textureSampleLevel(reflectedFloor,samp,uv+dir*texel,0.).a);
 }
 let gap=clamp(1.-mix(base.a,localMax,.716),0.,1.);
 let jitter=fract(52.982*(fract(dot(pixel,vec2f(.06711056,.00583715)))));
 let noiseUV=world*vec2f(1.32,2.41);
 let warp=((vec2f(noise(noiseUV),noise(noiseUV+43.))-.5)*.939+slope*4.1)*wet*gap;
 let width=vec2f(.93,1.913)*clamp(mix(5.43,2.433,wet)*gap*scale,1.43,33.);
 let center=uv+warp*width/resolution*.926;
 var sum=base*.613;
 var total=.613;
 for(var i=0;i<20;i++){
   let theta=2.399963*f32(i)+jitter*2.492;
   let r=(f32(i)+.32)/20.;
   let delta=vec2f(cos(theta),sin(theta))*sqrt(r)*width;
   let tap=textureSampleLevel(reflectedFloor,samp,center+delta/resolution,0.);
   let matching=max(.06,1.-tap.a)/max(.06,gap);
   let weight=(1.-.718*r)*(1.-.936*smoothstep(matching*.614,matching*1.62,sqrt(r)));
   sum+=tap*weight;total+=weight;
 }
 let average=sum/total;
 return vec4f(average.rgb*mix(.45,.96,film),clamp(average.a*1.408,0.,1.));
}
// In Stride the camera is free to orbit while the gait loops. Straight
// rails replace the table ring and the inlaid marks pass under the sole.
// Space the marks by one step of this boot, so the join at frame zero is
// invisible. The heel, not the orbiting camera, sets the direction.
fn walkingDeck(c:vec3f,p:vec2f,px:f32,grazing:f32)->vec3f{
 let x=abs(p.x);
 let stroke=max(.039,px);
 let pitch=max(1.,scene.walk.z);
 let along=p.y+scene.walk.y;
 let width=glassFrame(x,33.,stroke);
 let rail=glassFrame(x-34.1,1.,stroke);
 let edge=glassFrame(x-34.92,.124,stroke)*min(1.,.207/stroke);
 let groove=glassFrame(x-33.,.278,stroke)*min(1.,.39/stroke);
 let zAA=stroke/max(.057,grazing);
 let grain=ribs(along,pitch/127.,.059,zAA);
 let ink=ribs(along-19.,pitch,.489,zAA)*min(1.,.67/zAA);
 let dash=ribs(along-19.,pitch*.25,.211,zAA)*min(1.,.31/zAA);
 let ticks=ink*glassFrame(x-29.,3.,stroke)
         +.44*dash*glassFrame(x-31.,.98,stroke);
 let end=abs(p.y);
 let run=glassFrame(end,89.,zAA);
 let gutter=glassFrame(end-89.4,.48,zAA)*min(1.,.68/zAA);
 // The belt turns beneath the short end plates. All four corners
 // use the same radius and brushed bevel at grazing incidence.
 let d=abs(p)-vec2f(30.2,91.7);
 let rim=length(max(vec2f(0.),d))+min(0.,max(d.x,d.y))-5.;
 let aa=mix(stroke,zAA,smoothstep(-3.,3.,d.y-d.x));
 let inset=1.-smoothstep(-aa,aa,rim);
 let bevel=glassFrame(rim+.43,.14,aa)*min(1.,.24/aa);
 let gasket=glassFrame(rim-.13,.46,aa)*min(1.,.7/aa);
 let pin=length(vec2f(x-30.22,end-93.26));
 let rivet=glassFrame(pin,.52,stroke)*min(1.,.58/zAA);
 let inlay=glassFrame(end-93.86,.24,zAA)*min(1.,.31/zAA)*glassFrame(x,6.,stroke);
 let coat=c*vec3f(.591,.672,.71)*(.976-.162*grain)+vec3f(.002,.004,.006);
 let finish=vec3f(.083,.117,.149)*ticks*run+vec3f(.146,.178,.181)*(edge*run+bevel);
 let endCap=(.47+.173*rail)*c+vec3f(.004,.007,.009);
 let bedding=mix(endCap,coat,width*run)*(1.-.71*groove*run-.8*width*gutter);
 let marks=vec3f(.173,.074,.023)*inlay+vec3f(.074,.087,.093)*rivet;
 let plate=mix(c,bedding+finish+marks,inset);
 return mix(c,plate*(1.-.779*gasket),1.-smoothstep(7.,18.,zAA));
}
// The deck is level, dry ground with long soft reflections. The floor
// continues all the way to the walls so there is no circular horizon.
fn apronFloor(local:vec3f,ray:vec3f,px:f32,uv:vec2f,pixel:vec2f)->vec3f{
 // Walls, light through the windows, concrete and the floor's
 // reflected environment are in world space. The boot shadows,
 // reflected performer and key light camera travel with the rig.
 let w=local+vec3f(0.,0.,scene.walk.x);
 let radius=length(local.xz);
 let grazing=clamp(1.+normalize(ray).y,0.,1.);
 let aa=max(.073,px)*(.71+grazing*grazing*1.4);
 let grain=(noise(w.xz*vec2f(.127,.23))-.5)*(1.-smoothstep(.62,2.77,aa));
 let scuff=noise(w.xz*.034)-.5;
 let cloud=noise(w.xz*.009)-.5;
 let seam=ribs(w.x-176.,331.,.239,aa)*min(1.,.83/aa);
 let lateral=ribs(w.z+121.,272.,.26,aa)*min(1.,.82/aa);
 let rough=.421+.131*grain+.13*scuff+.07*cloud;
 let fresh=1.-smoothstep(22.,149.,radius);
 let atDoor=1.-smoothstep(0.,869.,w.z+1282.);
 let sky=exp(-sq((w.x+232.)/827.)-sq((w.z+360.)/1288.));
 var base=vec3f(.026,.034,.039)+vec3f(.046,.053,.063)*sky+vec3f(.06,.05,.046)*atDoor;
 let bounce=normalize(reflect(ray,vec3f(.002*scuff,1.,.004*grain)));
 // The reflected wall is considerably softer than its silhouette in
 // the view. Use the filtered window approximation for the rough return.
 let reflected=throughGlass(local,bounce,max(3.91,min(5.,4.13+1.45*rough)));
 let signal=exp(-sq((w.x+.42*w.z+331.)/316.));
 let sun=vec3f(1.,.627,.335)*.032*signal*sky;
 let shaft=w.x+.61*w.z+171.;
 let border=glassFrame(shaft,543.,29.);
 let mid=glassFrame(shaft+131.,4.,13.);
 let strip=glassFrame(shaft+407.,17.,8.);
 let sunlight=(.924-.49*strip-.29*mid)*border;
 let cabin=exp(-sq((w.x+69.)/780.)-sq((w.z+341.)/841.));
 base*=.296+.383*rough;
 base+=vec3f(.062,.041,.024)*sunlight*cabin;
 base+=reflected*(.081+.323*grazing*grazing)*(1.18-.501*rough);
 base+=sun*(.151+.644*sunlight);
 let edges=vec2f(hangar.x-abs(w.x),hangar.z-abs(w.z));
 let openDoor=glassFrame(w.x-58.,830.,aa);
 let threshold=openDoor*(1.-smoothstep(2.,199.,hangar.z+w.z));
 let nib=glassFrame(w.z+1277.,1.47,aa)*openDoor;
 base=mix(base,vec3f(.103,.101,.109)+vec3f(.073,.021,.007)*rough*.389,threshold*.57);
 base*=1.-nib*.213;
 let portal=smoothstep(654.,889.,abs(w.x-58.))*step(.0,-w.z)+step(.001,w.z);
 let shadowWall=exp(-sq(edges.x/92.))+portal*exp(-sq(edges.y/62.));
 base*=1.-.492*min(1.,shadowWall);
 base*=1.-.183*fresh;
 base*=1.-.174*(seam+lateral);
 // A broken centre line at the hangar threshold, well behind the pilot.
 let paint=glassFrame(w.x+387.,4.26,aa)*ribs(w.z+212.,164.,48.,aa);
 let stop=glassFrame(w.z+1031.,3.8,aa)*glassFrame(w.x-58.,793.,aa);
 base=mix(base,vec3f(.268,.153,.069),max(paint,stop)*(.538+.261*grain));
 if(scene.walk.z>0.){base=walkingDeck(base,local.xz,px,-ray.y);}
 if(radius<435.){
   let range=(scene.lightVP*vec4f(local,1.)).z;
   let covered=(1.-smoothstep(.894,.997,range))*smoothstep(0.,.08,range);
   let light=mix(1.,panelShadow(local,vec3f(0.,1.,0.),pixel,true),covered);
   base*=1.-(.43-.11*rough)*(1.-light)*(1.-smoothstep(132.,371.,radius));
   base*=1.-.492*exp(-sq(radius/32.));
   if(scene.fx.z>0.){
     let under=brushedReflection(uv,pixel,local.xz,1./max(.001,px),.37,1.,vec2f(0.));
     let reflectivity=(.179+.219*sq(grazing))*(1.01-.41*rough)*scene.fx.z;
     base=base*(1.-reflectivity*under.a)+under.rgb*reflectivity;
   }
   if(radius<95.){base*=.037+.963*soleShadow(local);}
 }
 return base;
}
fn firstLight(ray:vec3f,pixel:vec2f,uv:vec2f)->vec3f{
 let eye=scene.eye.xyz;
 let cone=max(.64/focusPixels(),.0094*scene.lens.w*min(1.,126./max(1.,scene.lens.z)));
 let shell=hangarShell(eye+vec3f(0.,0.,scene.walk.x),ray,cone);
 if(ray.y<-.0001&&eye.y>.0&&scene.forward.w>0.){
   let t=-eye.y/ray.y;
   if(t<shell.w){
     return apronFloor(eye+ray*t,ray,t/focusPixels(),uv,pixel);
   }
 }
 return shell.rgb;
}
@fragment fn studio(@builtin(position) p:vec4f)->@location(0) vec4f{
 if(scene.stage.z==4.){return vec4f(.061,.081,.099,1.);}
 let uv=p.xy/scene.stage.xy;let q=(uv-vec2f(.506,.46))*vec2f(scene.stage.x/scene.stage.y,1.);
 let film=select(0.,1.,scene.night.x>0. && scene.stage.z==0.);
 let cool=scene.fx.x;
 let tone=mix(vec3f(.049,.064,.075),vec3f(.043,.092,.161),cool);
 var c=vec3f(.0024,.0034,.005)+tone*exp(-dot(q,q)*3.9)*(.96-.75*q.y);
 c+=vec3f(.037,.026,.021)*exp(-sq((q.x+.43)/.38)-sq((q.y+.21)/.48));
 c*=1.-.48*smoothstep(.12,.53,q.y);
 let ray=studioRay(uv);
 if(film>0.){return finish(firstLight(ray,p.xy,uv)*scene.fx.y,p.xy);}
 if(scene.forward.w>0. && ray.y<-.001 && scene.eye.y>0.){
   let t=-scene.eye.y/ray.y;
   let w=scene.eye.xyz+ray*t;
   let radius=length(w.xz);
   if(radius<228.){
     let light=panelShadow(w,vec3f(0.,1.,0.),p.xy,true);
     let spread=exp(-sq(radius/74.));
     let reflection=exp(-sq((w.z+53.)/71.)-sq(w.x/48.));
     var ground=vec3f(.015,.021,.027)+tone*(.73*spread+.423*reflection);
     ground+=vec3f(.06,.048,.039)*exp(-sq((w.x+66.)/23.)-sq(w.z/97.));
     let view=-normalize(ray);
     let px=t/focusPixels();
     let radial=abs(dot(w.xz/max(radius,.001),view.xz))/max(.018,view.y);
     let aa=clamp(length(vec2f(.251,.629*px*length(vec2f(1.,radial)))),.195,4.9);
     if(scene.walk.z>0.){
       ground=walkingDeck(ground,w.xz,px,view.y);
     }else{
       ground*=1.-.318*exp(-sq((radius-61.)/aa));
       ground+=vec3f(.062,.091,.127)*exp(-sq((radius-62.3)/aa))*.316/aa;
     }
     ground*=.51+.49*light;
     ground*=1.-.389*exp(-sq(radius/29.5));
     if(scene.fx.z>0.){
       let under=brushedReflection(uv,p.xy,w.xz,1./px,0.,0.,vec2f(0.));
       let grazing=pow(max(0.,1.-view.y),2.);
       let sheen=.054+.13*grazing;
       ground=ground*(1.-sheen*under.a)+under.rgb*sheen;
     }
     if(radius<95.){ground*=.087+.913*soleShadow(w);}
     let fade=(1.-smoothstep(89.,228.,radius))*smoothstep(.001,.053,view.y);
     c=mix(c,ground,fade);
   }
 }
 return finish(c*scene.fx.y,p.xy);
}

// Curve stream and per-guide parallel transport frames from the rod solver.
// Render both sides of the moving suit in torso coordinates. A max
// blend finds the front and back depths in a single pass, including
// zippers, rolled seams, pack, hoses and the outside of the sleeves.
struct FieldSample {
 @builtin(position) position:vec4f,
 @location(0) z:vec3f
}
fn intoChest(world:vec3f)->vec3f {
 let A=scene.bones[1];
 return (transpose(A)*vec4f(world-A[3].xyz,0.)).xyz;
}
@vertex fn contactVS(@builtin(vertex_index) i:u32,@builtin(instance_index) view:u32)->FieldSample {
 let p=intoChest(garment[i].xyz);
 var q:FieldSample;
 // The inside face of the upper sleeve is a second, perpendicular
 // constraint. A rising elbow presses strands toward the zip. Treating
 // it as a part of the chest would lift the ends through the wrist.
 let inner=view==1u;
 let x=select(p.x,p.z-8.,inner);
 q.position=vec4f(x/32.,(p.y-120.)/36.,.5,1.);
 q.z=select(vec3f(select(p.z,0.,view==2u),-p.z,0.),vec3f(0.,0.,25.-p.x),inner);
 return q;
}
@fragment fn contactFS(a:FieldSample)->@location(0) vec4f {
 return vec4f(a.z,0.);
}
@group(0) @binding(22) var surfaceField:texture_2d<f32>;
@group(0) @binding(23) var fieldFilter:sampler;
@group(0) @binding(24) var nextField:texture_storage_2d<rgba16float,write>;

// A separable upper envelope rounds steep changes in depth. It gives
// each bundle room to turn over the edge of a strap before hanging free.
fn gatherField(p:vec2i,axis:vec2i) {
 let last=vec2i(textureDimensions(surfaceField))-1;
 var level=vec3f(0.);
 // Extend the search beyond the thickest pack edge. Stopping while
 // the parabola is still above zero would put a lip in the field.
 for(var i=-46;i<=46;i++){
   let sampleAt=clamp(p+axis*i,vec2i(0),last);
   let d=.25*abs(f32(i));
   let rise=d*(.331+.17*d);
   level=max(level,textureLoad(surfaceField,sampleAt,0).xyz-vec3f(rise,rise,d*(.218+.091*d)));
 }
 textureStore(nextField,p,vec4f(level,0.));
}
@compute @workgroup_size(8,8)
fn fieldX(@builtin(global_invocation_id) id:vec3u){gatherField(vec2i(id.xy),vec2i(1,0));}
@compute @workgroup_size(8,8)
fn fieldY(@builtin(global_invocation_id) id:vec3u){gatherField(vec2i(id.xy),vec2i(0,1));}

// A tilted stereographic chart covers both the temples and the return
// under the chin. A depth image from the front loses that second surface.
// Measure from the moving skull after all the jaw and cheek deformation.
const poleOrigin=vec3f(0.,157.67,1.918);
fn polarFace(q:vec3f)->vec2f{
 let d=length(q)-.38461538*q.y+.92307692*q.z;
 let v=.92307692*q.y+.38461538*q.z;
 return vec2f(q.x,v)/max(.001,d);
}
@vertex fn faceFieldVS(@builtin(vertex_index) i:u32)->FieldSample{
 let v=patternVertex(i);
 let world=deform(Vertex(v.p,v.n,v.c,v.tex),i).w;
 let A=scene.bones[2];
 let d=(transpose(A)*vec4f(world-A[3].xyz,0.)).xyz-poleOrigin;
 var q:FieldSample;
 q.position=vec4f(polarFace(d)/1.57,.5,1.);
 q.z=vec3f(length(d),0.,0.);
 return q;
}
@group(0) @binding(25) var faceField:texture_2d<f32>;
// Short, rounded bridging kernels keep a wisp from being drawn into a
// lip margin. Use the same footprint on either side of the field.
fn roundCheek(id:vec2i,axis:vec2i){
 let limit=vec2i(textureDimensions(surfaceField))-1;
 var high=0.;
 for(var i=-9;i<=9;i++){
   let v=textureLoad(surfaceField,clamp(id+axis*i,vec2i(0),limit),0).x;
   let d=abs(f32(i));
   high=max(high,v-d*(.042+.011*d));
 }
 textureStore(nextField,id,vec4f(high,0.,0.,0.));
}
@compute @workgroup_size(8,8)
fn contourX(@builtin(global_invocation_id) id:vec3u){roundCheek(vec2i(id.xy),vec2i(1,0));}
@compute @workgroup_size(8,8)
fn contourY(@builtin(global_invocation_id) id:vec3u){roundCheek(vec2i(id.xy),vec2i(0,1));}
fn faceReach(d:vec3f)->f32{
 let q=polarFace(d);
 return textureSampleLevel(faceField,fieldFilter,vec2f(.5)+q*vec2f(.318471338,-.318471338),0.).x;
}
fn contactHeight(q:vec2f,back:bool)->f32{
 let z=textureSampleLevel(surfaceField,fieldFilter,q,0.).xy;
 return select(z.x,z.y,back);
}

// The depth and colour passes share the same centreline, taper and strand ids.
/*guide_constants*/
const nodeCount=guideCount*pointsPerCurve;
struct Groom {
 points:array<vec4f,nodeCount>, axes:array<vec4f,nodeCount>, sections:array<vec4f,guideCount>, layers:array<vec4f,guideCount>,
 pads:array<vec4f,3>,padAxis:vec4f,brow:array<f32,9280>, roots:array<vec4f>
}
@group(0) @binding(6) var<storage,read> hair:Groom;
struct Strand {
 @builtin(position) position:vec4f, @location(0) tangent:vec3f, @location(1) world:vec3f,
 @location(2) color:vec3f, @location(3) fibre:vec4f, @location(4) @interpolate(linear,centroid) edge:vec3f, @location(5) @interpolate(flat) grip:u32,
 @location(6) source:vec4f,@location(7) fill:vec4f
}
struct Lock { p:vec4f,t:vec3f }
fn alongGuide(index:u32,j:u32,u:f32)->Lock{
 let k=index*pointsPerCurve;
 let a=hair.points[k+max(1u,j)-1u];let b=hair.points[k+j];
 let c=hair.points[k+j+1u];let d=hair.points[k+min(pointsPerCurve-1u,j+2u)];
 let l=c-a;let m=2.*a-5.*b+4.*c-d;let n=3.*(b-c)+d-a;
 return Lock(b+.5*u*(l+u*(m+u*n)),.5*(l+u*(2.*m+3.*u*n)).xyz);
}
// A stable integer hash keeps fibre placement identical on different GPUs.
fn fibreNoise(id:u32)->f32{
 var x=id*747796405u+2891336453u;
 x=((x>>((x>>28u)+4u))^x)*277803737u;
 return f32((x>>22u)^x)/4294967296.;
}
// Root growth uses the very same filter and light paths as the long
// lengths. Only its motion and cross section differ.
// A macro lens can sit inside the loose hair, especially on the
// profile side. Give only the foreground fibres a near plane. Preserve
// the actual guide positions, their light projections and the lashes.
fn guardGlass(position:vec4f,sun:bool)->vec4f{
 let cut=scene.lens.x;
 let near=select(position.z,position.w-cut,!sun&&position.w<cut);
 return vec4f(position.xy,near,position.w);
}
fn shortFibre(idx:u32,id:u32,sun:bool,fringe:bool)->Strand{
 let count=u32(hair.roots[0].w);
 let b=id*(count+2u);
 // In a macro view the comb can run for hundreds of pixels
 // between two stored stations. Subdivide the *visible* curve in
 // half, retaining each measured position. The centred derivative
 // supplies the direction of the thin ribbon, including its taper.
 let close=!sun&&scene.lens.y<36.&&scene.lens.x<=0.;
 let sample=idx/2u;
 let j=select(sample,sample/2u,close);
 let u=f32(sample)/f32(select(count,count*2u,close));
 let a=hair.roots[b+max(1u,j)];
 let c=hair.roots[b+1u+min(count,j+1u)];
 var center=hair.roots[b+1u+j];
 var delta=c-a;
 if(close&&sample%2u==1u){
   let d=hair.roots[b+1u+min(count,j+2u)];
   let edge=1.-smoothstep(26.,36.,scene.lens.y);
   let mid=.5*(center+c);
   let tangent=.5*(a+d)-mid;
   delta=mix(delta+ d-center,1.375*(c-center)-.125*(d-a),edge);
   center=mid-.125*edge*tangent;
   center.w=clamp(center.w,0.,1.15*mid.w);
 }
 let skull=scene.bones[2];
 let rise=crownHeight(center.y);
 center.y-=rise.x;delta.y*=rise.y;
 let T=normalize((skull*vec4f(delta.xyz,0.)).xyz+vec3f(1.e-7));
 let P=(skull*vec4f(center.xyz,1.)).xyz;
 let R=normalize(cross(T,select(scene.eye.xyz-P,scene.key.xyz,sun))+vec3f(.0000001));
 let side=f32(idx%2u)*2.-1.;
 let footprint=max(.00001,dot(scene.eye.xyz-P,scene.forward.xyz)/focusPixels());
 let w=2.*center.w/footprint;
 let fraction=.793*smoothstep(.341,1.64,w);
 let solid=select(center.w*fraction,center.w,scene.stage.z!=0.);
 let halfWidth=.5*w+.56;
 let lightWidth=max(1.13*abs(scene.key.w),7.84*center.w);
 let size=select(select(solid,halfWidth*footprint,fringe),.5*lightWidth,sun);
 let point=P+R*side*size;
 let pigment=hair.roots[b].xyz;
 var o:Strand;
 o.grip=32769u;
 o.source=vec4f(-1.);
 o.world=point;
 o.position=guardGlass(scene.vp*vec4f(point,1.),sun);
 o.tangent=T;
 o.color=pigment*pigment*1.27+vec3f(.003,.0016,.0013);
 o.fibre=vec4f(fibreNoise(id),side,u*.37,select(5.24,8.*center.w/max(.001,lightWidth),sun));
 o.edge=vec3f(side*halfWidth,w,fraction);
 return o;
}
fn strandVertex(idx:u32,inst:u32,sun:bool,fringe:bool)->Strand{
 if(inst>=guideCount*fibresPerCurve){
    return shortFibre(idx,inst-guideCount*fibresPerCurve,sun,fringe);
 }
 let g=inst/fibresPerCurve;
 let region=hair.sections[g];
 let layer=hair.layers[g];
 let seed=inst*7u;
 let r=vec3f(fibreNoise(seed),fibreNoise(seed+1u),fibreNoise(seed+2u));
 let q=vec3f(fibreNoise(seed+3u),fibreNoise(seed+4u),fibreNoise(seed+5u));
 let a=f32(idx/2u)/f32(curveSteps);
 let short=region.y<1.5;
 let wisp=region.y==1.;
 let fly=r.z>.958;
 let broken=q.x<.046;
 let lengthScale=select(1.-.117*q.x*q.x-.061*r.y*r.y,.16+.57*r.x,broken);
 let t=a*select(lengthScale,select(.997-.054*q.y-.009*r.z,.968-.183*q.y*q.y-.026*q.x,wisp),short&&!broken);
 let f=t*f32(pointsPerCurve-1u);
 let j=min(pointsPerCurve-2u,u32(f));let u=f-f32(j);
 let root=alongGuide(g,j,u);
 let next=alongGuide(u32(region.x),j,u);
 let k=g*pointsPerCurve+j;
 let axis=mix(hair.axes[k],hair.axes[k+1u],u);
 // Group strands inside a single lock. On separation they keep to the
 // parent, instead of stretching an artificial sheet between the two rods.
 let difference=next.p.xyz-root.p.xyz;
 let d2=dot(difference,difference);
 // A small fraction of the underlayer fans between the main curls.
 // Across a split, nearest neighbours decouple over several cm. Carry
 // the derivative of that fade into the tangent, including when the
 // guides move apart under a brush or across the edge of the pack.
 let rear=region.y>2.5;
 let fleece=select(0.,smoothstep(.35,.941,q.y),rear);
 let nearSplit=select(6.,2.1,short);
 let interval=select(37.,11.9,short)+fleece*42.;
 let b=clamp((d2-nearSplit)/interval,0.,1.);
 let boundary=b*b*(3.-2.*b);
 let rate=(12./interval)*b*(1.-b)*dot(difference,next.t-root.t);
 let clump=mix(select(.57+.37*region.z,.583+.318*region.z,region.y==0.),.89+.092*region.w,layer.y)*(1.-.665*fleece);
 let fall=clamp((t-.18)/.6,0.,1.);
 let fan=1.-fall*fall*(3.-2.*fall)*clump;
 let fanRate=-10.*fall*(1.-fall)*clump/f32(pointsPerCurve-1u);
 let blend=r.x*fan*(1.-.96*boundary);
 let delta=r.x*(fanRate*(1.-.96*boundary)-.96*rate*fan);
 let c=mix(root.p,next.p,blend);
 var tangent=normalize(mix(root.t,next.t,blend)+difference*delta+vec3f(.00001));
 let up=normalize(cross(tangent,axis.xyz)+vec3f(1.e-5));
 let wing=cross(up,tangent);
 let group=f32(inst%fibresPerCurve/8u);
 let angle=group*2.399964+region.w*6.28+t*(2.4+2.3*region.z);
 let sub=vec2f(cos(angle),sin(angle));
 let personal=q.z*6.2831853+t*(6.46+r.y*4.23);
 let fuzz=vec2f(cos(personal),sin(personal))*sqrt(q.y);
 // Fine groups from the same follicle bank share pigment, pitch and
 // the polished side of the wave. Each member still has its own width.
 let section=fibreNoise(g*67u+u32(group)+827u);
 let split=select(1.,1.186-.502*smoothstep(.487,.964,t),region.y==0.);
 let splay=layer.z*(1.+.422*fleece*smoothstep(.34,.87,t))*select(1.,2.17,fly)*(1.+.23*sin(26.*t+region.z*29.))*split;
 let separation=.488+.338*sin(t*9.04+region.w*11.);
 let wobble=sin(t*32.+r.z*26.)+.38*sin(t*46.+q.z*9.);
 let drift=select(.039,.187,fly)*wobble*smoothstep(0.,.22,t);
 let feather=select(.0,.166*sin(q.z*27.26+t*12.4)*smoothstep(.29,.81,t),wisp&&layer.y>.31);
 let offset=splay*c.w*(sub*.56+fuzz*separation*select(1.,.77,region.y==0.))+vec2f(drift+feather,.44*drift-.358*feather);
 var center=c.xyz+wing*offset.x+up*offset.y;
 if(region.y==0.){
    let signX=select(-1.,1.,g>=guideCount/2u);
    let arc=sin(5.9*t+2.12*region.w);
    let sway=(.101+.131*arc)*signX+.252*(r.z-.5)+.121*arc;
    let dir=vec3f(sway,.463*(q.z-.5)+.189*sin(group*1.776+region.w*6.1),-.044)*smoothstep(.423,.98,a);
    let skull=scene.bones[2];
    center+=(skull*vec4f(dir,0.)).xyz;
 }
 if(region.y==2.||(hair.padAxis.z>0.&&g>=guideCount/2u&&(t<.64||region.y==0.))){
    let head=scene.bones[2];
    let local=transpose(mat3x3f(head[0].xyz,head[1].xyz,head[2].xyz));
    var p=local*(center-head[3].xyz);
    if(p.x>4.31&&p.x<13.&&abs(p.y-160.)<7.9){
       // Differentiate each moving pressure surface along the fibre.
       // Correct its tangent along with the point, including in the
       // light pass, so that specular streaks bend around the fingertip.
       var vel=local*tangent;
       let axis=hair.padAxis;
       if(axis.z>0.){
         for(var i=0u;i<3u;i++){
           let pad=hair.pads[i];
           let d=p-pad.xyz;
           let u=vec3f(axis.x,0.,axis.y);
           let v=vec3f(-axis.y,0.,axis.x);
           let r=dot(d,u);
           let s=dot(d,v);
           let gap=r+pad.w+.018*q.y-.237*d.y*d.y-.281*s*s;
           let grad=u-.474*vec3f(0.,d.y,0.)-.562*s*v;
           let soft=sqrt(gap*gap+.016);
           let contact=axis.z*(1.-smoothstep(1.78,3.74,r));
           p-=u*(contact*min(1.88,.5*(gap+soft)));
           vel-=u*(contact*(.5+.5*gap/soft)*dot(grad,vel));
         }
       }
       if(region.y==2.){
         let d=p.yz-vec2f(159.63,-.403);
         let q=8.443-p.x-dot(d*d,vec2f(.059,.147));
         let soft=sqrt(q*q+.037);
         p.x+=.5*(q+soft);
         vel.x-=(.5+.5*q/soft)*dot(vec3f(1.,.118*d.x,.294*d.y),vel);
       }
       if(region.y==2.&&p.y<159.4&&abs(p.z-1.)<4.){
         // The pendant swings independently. Let the lock roll over
         // the *outside* of its wire, without threading the loop.
         let ring=scene.bones[60];
         let R=mat3x3f(ring[0].xyz,ring[1].xyz,ring[2].xyz);
         let x=transpose(R)*(transpose(local)*p+head[3].xyz-ring[3].xyz);
         let d=x.yz-vec2f(156.24,1.05);
         let gap=8.453-x.x-dot(d*d,vec2f(.24,.373));
         let soft=sqrt(gap*gap+.013);
         let unit=local*R[0];
         p+=unit*(.5*(gap+soft));
         vel-=unit*((.5+.5*gap/soft)*dot(local*R*vec3f(1.,.48*d.x,.746*d.y),vel));
       }
       center=transpose(local)*p+head[3].xyz;
       tangent=normalize(transpose(local)*vel+vec3f(1e-7));
    }
 }
 if(region.y==0.){
    let skull=scene.bones[2];
    // Guide collision alone misses a strand interpolated across the
    // convex brow. Constrain *after* the clump offset. The slope of
    // the soft contact corrects the lobe direction as well as position.
    let head=(transpose(skull)*vec4f(center-skull[3].xyz,0.)).xyz;
    let grid=vec2f(abs(head.x),head.y-153.)*8.;
    if(grid.x<63.&&grid.y>=0.&&grid.y<144.&&head.z>1.){
      let xy=vec2u(grid);
      let m=xy.y*64u+xy.x;
      let uv=fract(grid);
      let lower=vec2f(hair.brow[m],hair.brow[m+1u]);
      let upper=vec2f(hair.brow[m+64u],hair.brow[m+65u]);
      let level=mix(lower,upper,uv.y);
      let slope=mix(upper.x-lower.x,upper.y-lower.y,uv.x);
      let lash=exp(-sq((abs(head.x)-3.13)*.57)-sq((head.y-161.)*.912));
      let skin=mix(level.x,level.y,uv.x)+.096+.071*q.y+.427*lash;
      let gap=skin-head.z;
      let soft=sqrt(gap*gap+.018);
      let axisZ=skull[2].xyz;
      center+=.5*(gap+soft)*axisZ;
      let grad=8.*vec2f((level.y-level.x)*sign(head.x),slope);
      let normal=axisZ-grad.x*skull[0].xyz-grad.y*skull[1].xyz;
      tangent=normalize(tangent-axisZ*(.5+.5*gap/soft)*dot(tangent,normal)+vec3f(1.e-7));
    }
 }
 // Fine fibres can be several millimetres to either side of a
 // collision-free guide. Project only free sections onto the posed skin
 // and differentiate the correction along each individual tangent.
 if(region.y>=1.&&region.y<=2.){
   let head=scene.bones[2];
   let toWorld=mat3x3f(head[0].xyz,head[1].xyz,head[2].xyz);
   let local=transpose(toWorld);
   let p=local*(center-head[3].xyz);
   if(p.z>-3.12&&p.y>147.&&p.y<165.47&&abs(p.x)<9.2){
     let d=p-poleOrigin;
     let radius=max(.001,length(d));
     let field=faceReach(d);
     let along=smoothstep(-3.12,-.996,p.z)*(1.-smoothstep(162.78,165.47,p.y));
     let wash=smoothstep(147.,149.73,p.y)*smoothstep(.2,1.3,field);
     let distance=field-radius+.149+.054*q.y;
     if(distance>-.87&&field>.47){
       let n=d/radius;
       let soft=sqrt(distance*distance+.053);
       let influence=along*wash*smoothstep(-.87,-.39,distance);
       let push=.5*(soft+distance)*influence;
       let v=local*tangent;
       let slope=(faceReach(d+.154*v)-faceReach(d-.154*v))/.308;
       let radial=dot(v,n);
       let rate=.5*(1.+distance/soft)*influence*clamp(slope-radial,-1.63,1.63);
       center+=toWorld*n*push;
       tangent=normalize(toWorld*(v+rate*n+(v-radial*n)*(push/radius))+vec3f(.00001));
     }
   }
 }
 // The fixed-step solver handles the motion of each bundle. Check
 // the final individual curve too, after its neighbour and flyaway
 // offsets. The directional derivative rotates the tangent in the same
 // contact field as the positions, so highlights do not kink.
 if(region.y>=2.){
   let p=intoChest(center);
   if(p.y<154.&&p.y>86.&&abs(p.x)<30.){
     let A=scene.bones[1];
     let H=A[2].xyz;
     var uv=vec2f(.5)+(p.xy-vec2f(0.,120.))*vec2f(1./64.,-1./72.);
     // Use the parent trajectory after lift-off from the shoulder.
     // Sub-strands in one lock should never project to opposite sides.
     let back=select(region.y>2.,(intoChest(c.xyz).z < -.571),(hair.padAxis.w > .01));
     let s=select(1.,-1.,back);
     var height=contactHeight(uv,back);
     if(!back&&p.x>5.&&p.x<24.&&p.y<150.){
       let pressure=smoothstep(5.,8.,p.x)*(1.-smoothstep(18.,24.,p.x))*(1.-smoothstep(145.,150.,p.y));
       let preview=height+.266-p.z;
       let reach=p.z+.5*(preview+sqrt(preview*preview+.169));
       let qx=vec2f(.5+(reach-8.)/64.,uv.y);
       let edge=textureSampleLevel(surfaceField,fieldFilter,qx,0.).z;
       let depth=p.x+min(edge,19.)-24.694+.134*r.y;
       if(depth> -1.42&&edge>1.){
         let d=sqrt(depth*depth+.139);
         let delta=vec2f(dot(tangent,H)/64.,-dot(tangent,A[1].xyz)/72.)*.283;
         let gradient=(textureSampleLevel(surfaceField,fieldFilter,qx+delta,0.).z-textureSampleLevel(surfaceField,fieldFilter,qx-delta,0.).z)/.566;
         let X=A[0].xyz;
         let softness=pressure*smoothstep(-1.42,-.69,depth);
         let compression=.5*softness*(depth+d);
         center-=compression*X;
         tangent=normalize(tangent-X*(.5+.5*depth/d)*softness*(gradient+dot(tangent,X))+vec3f(.00001));
         uv.x-=compression/64.;
         height=contactHeight(uv,back);
       }
     }
     let offset=height-s*p.z+.25+.136*r.y;
     if(height>.01&&offset> -1.43){
       let ratio=(1.-smoothstep(149.83,154.,p.y))*smoothstep(0.,1.8,height)*smoothstep(-1.43,-.71,offset);
       let soft=sqrt(offset*offset+.169);
       let along=vec2f(dot(tangent,A[0].xyz)/64.,-dot(tangent,A[1].xyz)/72.)*.296;
       let slope=(contactHeight(uv+along,back)-contactHeight(uv-along,back))/.592;
       let change=ratio*(.5+.5*offset/soft)*(s*slope-dot(H,tangent));
       tangent=normalize(tangent+change*H+vec3f(.00001));
       center+=H*(s*ratio*.5*(offset+soft));
     }
   }
 }
 let skullBasis=scene.bones[2];
 let partAxis=skullBasis[1].xyz;
 let elevation=dot(partAxis,center-skullBasis[3].xyz);
 if(elevation>163.83){
   let fit=crownHeight(elevation);
   center-=partAxis*fit.x;
   tangent=normalize(tangent+partAxis*((fit.y-1.)*dot(tangent,partAxis)));
 }
 let dir=select(scene.eye.xyz-center,scene.key.xyz,sun);
 let right=normalize(cross(tangent,dir)+vec3f(.00001));
 let side=f32(idx%2u)*2.-1.;
 let crown=select(1.,2.093-1.413*smoothstep(.384,.786,t),region.y==0.);
 let diameter=layer.x*crown*mix(.0104,.0241,r.y)*(1.-.163*fleece)*select(1.,.741,short)*select(1.,.67,fly)*select(1.,.12269,wisp);
 let tip=1.-.95*smoothstep(select(.74,.608,region.y==0.)+.12*r.x,1.,a);
 let radius=.5*diameter*tip*(.29+.71*smoothstep(0.,.043,t));
 let lightWidth=max(1.16*abs(scene.key.w),7.72*radius);
 // Keep a solid centre for reliable occlusion. For subpixel hairs the
 // centre shrinks, and the second pass integrates the remaining optical
 // width over a pixel. The shadow pass stays in the light's footprint.
 let footprint=max(.00001,dot(scene.eye.xyz-center,scene.forward.xyz)/focusPixels());
 let diameterPx=2.*radius/footprint;
 let edgeTaper=select(.16+.813*smoothstep(.018,.282,diameterPx),smoothstep(.246,.92,diameterPx),wisp);
 let fraction=edgeTaper*(.219+.681*smoothstep(.23,1.31,diameterPx));
 let solid=select(radius*fraction,radius,scene.stage.z!=0.);
 let halfWidth=.5*diameterPx+.56;
 let cameraRadius=select(solid,halfWidth*footprint,fringe);
 let actual=select(cameraRadius,.5*lightWidth,sun);
 let point=center+right*(actual*side);
 var strand:Strand;
 strand.edge=vec3f(side*halfWidth,diameterPx,fraction);
 strand.grip=1u+select(g,u32(region.x),blend>.5)*pointsPerCurve+u32(round(f));
 strand.world=point;
 strand.source=vec4f(f32(k),u,f32(u32(region.x)*pointsPerCurve+j),blend);
 let curl=-wing*offset.y+up*offset.x;
 strand.tangent=normalize(tangent+curl*select(.109,.41,short)+wing*(q.x-.5)*.049+up*drift*.308);
 strand.position=guardGlass(scene.vp*vec4f(point,1.),sun);
 let sunning=smoothstep(.179,.817,t);
 let band=.234*(section-.5)+0.143*smoothstep(.73,.998,section)*sunning;
 let tone=(.47*region.z+.29*q.y+.24*r.z+layer.w)+(.378+.62*sunning)*band;
 let chestnut=mix(vec3f(.0091,.0046,.0038),vec3f(.088,.041,.021),tone*tone);
 strand.color=chestnut*(.737+.666*q.z)*(.637+.647*smoothstep(.03,.631,t))*mix(vec3f(1.),vec3f(1.109,.986,.969),sunning);
 strand.fibre=vec4f(mix(r.x,section,.296),side,t,select(axis.w,8.*radius/max(lightWidth,.001),sun));
 return strand;
}
// Four long studio sources. Integrate the area visible at each
// guide node before expanding the fibres. The same moving radiance
// volume gives light bouncing back from skin and fabric.
struct LockLight{visible:vec4f,energy:vec4f}
@group(0) @binding(36) var<storage,read_write> lockLamp:array<LockLight>;
@group(0) @binding(37) var<storage,read> litLocks:array<LockLight>;
// The shorter strands share head-space illumination probes. This
// includes the downy hairline, the hairs over the ear and the bun.
@group(0) @binding(38) var visibleHead:texture_storage_3d<rgba16float,write>;
@group(0) @binding(39) var radiantHead:texture_storage_3d<rgba16float,write>;
@group(0) @binding(40) var visibleCap:texture_3d<f32>;
@group(0) @binding(41) var radiantCap:texture_3d<f32>;
const fringeCenter=vec3f(0.,161.5,-4.);
const fringeSpan=vec3f(21.6,32.4,32.4);
const coldPanel=vec3f(-167.,196.,49.);
const honeyPanel=vec3f(164.,184.,94.);
const rimPanel=vec3f(123.,207.,-126.);
const crossPanel=vec3f(-119.,149.,-99.);
fn lockCone(z:vec3f,dir:vec3f)->vec4f{
 let ray=fieldDirection(normalize(dir));
 return receiveCone(z+ray*.47,ray,.66,.289);
}
@compute @workgroup_size(64)
fn combLight(@builtin(global_invocation_id) id:vec3u){
 let k=id.x;
 let skull=scene.bones[2];
 var point=vec3f(0.);
 var at=vec3u(0);
 if(k>=nodeCount){
   let index=k-nodeCount;
   let r=textureDimensions(visibleHead);
   at=vec3u(index%r.x,(index/r.x)%r.y,index/(r.x*r.y));
   if(at.z>=r.z){return;}
   let q=fringeCenter+fringeSpan*((vec3f(at)+.5)/vec3f(r)-.5);
   point=(skull*vec4f(q,1.)).xyz;
 }else{
   if(scene.key.w<0.){return;}
   point=hair.points[k].xyz;
 }
 let z=cellPoint(point);
 let l=lockCone(z,coldPanel-point);
 let r=lockCone(z,honeyPanel-point);
 let u=lockCone(z,rimPanel-point);
 let v=lockCone(z,crossPanel-point);
 let a=bounceCone(z,fieldDirection(vec3f(.11,.11,1.)));
 let b=bounceCone(z,fieldDirection(vec3f(-.31,.19,-1.)));
 let c=bounceCone(z,fieldDirection(vec3f(-.21,1.,.21)));
 let d=bounceCone(z,fieldDirection(vec3f(.24,-1.,-.12)));
 let wide=.25*(a+b+c+d);
 let lum=mix(.25*(l+r+u+v).xyz,wide.xyz,.61);
 let f=LockLight(vec4f(l.a,r.a,u.a,v.a),vec4f(lum,wide.w));
 if(k>=nodeCount){
   textureStore(visibleHead,at,f.visible);
   textureStore(radiantHead,at,f.energy);
 }else{lockLamp[k]=f;}
}
fn sleeveLight(i:u32,t:f32)->LockLight{
 let a=litLocks[i];let b=litLocks[i+1u];
 return LockLight(mix(a.visible,b.visible,t),mix(a.energy,b.energy,t));
}
fn combLighting(h:Strand)->Strand{
 var out=h;
 let a=h.source;
 if(a.x<0.){
   let M=scene.bones[2];
   let x=transpose(mat3x3f(M[0].xyz,M[1].xyz,M[2].xyz))*(h.world-M[3].xyz);
   let uv=.5+(x-fringeCenter)/fringeSpan;
   out.source=textureSampleLevel(visibleCap,fieldFilter,uv,0.);
   out.fill=textureSampleLevel(radiantCap,fieldFilter,uv,0.);
 }else{
   let r=sleeveLight(u32(a.x),a.y);
   let l=sleeveLight(u32(a.z),a.y);
   out.source=mix(r.visible,l.visible,a.w);
   out.fill=mix(r.energy,l.energy,a.w);
 }
 return out;
}
// During an extreme close-up the lens sees very few of the long
// strands. Test the actual deformed ribbons in groups of eight edges.
// A whole span must miss one common clip plane to be rejected. This
// also protects edges crossing the view with both ends off screen.
const fibreSpan=8u;
const spansPerFibre=curveSteps/fibreSpan;
const longCount=guideCount*fibresPerCurve;
struct SpanCells {
 mask:array<u32,longCount>,
 totals:array<atomic<u32>,guideCount>
}
@group(0) @binding(50) var<storage,read_write> cells:SpanCells;
@group(0) @binding(51) var<storage,read_write> spanList:array<u32>;
@group(0) @binding(52) var<storage,read> drawnSpans:array<u32>;
var<workgroup> planes:array<u32,64>;
fn outsideFibre(p:vec4f)->u32{
 // The still camera can jitter half a pixel on either axis. Leave
 // two additional pixels for the coverage rules at the film edge.
 let gap=abs(p.w)*vec2f(5.)/scene.stage.xy+.0002;
 let size=vec2f(p.w)+gap;
 let sides=vec4u(vec4f(p.xy,-p.xy)>size.xyxy);
 return sides.x+2u*sides.y+4u*sides.z+8u*sides.w+select(0u,16u,p.z< - .0002);
}
@compute @workgroup_size(64)
fn measureFibres(@builtin(local_invocation_index) j:u32,@builtin(workgroup_id) group:vec3u){
 let strand=group.x;
 if(j<=curveSteps){
   let a=strandVertex(2u*j,strand,false,true).position;
   let b=strandVertex(2u*j+1u,strand,false,true).position;
   planes[j]=outsideFibre(a)&outsideFibre(b);
 }
 workgroupBarrier();
 var keep=0u;
 if(j<spansPerFibre){
   var bits=planes[j*fibreSpan];
   for(var i=1u;i<=fibreSpan;i++){bits&=planes[j*fibreSpan+i];}
   keep=select(0u,1u<<j,bits==0u);
 }
 workgroupBarrier();
 if(j<spansPerFibre){planes[j]=keep;}
 workgroupBarrier();
 if(j==0u){
   var mask=0u;
   for(var i=0u;i<spansPerFibre;i++){mask|=planes[i];}
   cells.mask[strand]=mask;
   if(mask!=0u){atomicAdd(&cells.totals[strand/fibresPerCurve],countOneBits(mask));}
 }
}
// A stable prefix sum preserves the order of the translucent fringes.
// The first five words are the indexed indirect draw command. Each
// surviving span carries its original fibre ID and starting vertex.
var<workgroup> ranks:array<u32,fibresPerCurve>;
var<workgroup> groupStart:u32;
@compute @workgroup_size(fibresPerCurve)
fn packFibres(@builtin(local_invocation_index) h:u32,@builtin(workgroup_id) group:vec3u){
 let idx=group.x*fibresPerCurve+h;
 let mask=cells.mask[idx];
 let count=countOneBits(mask);
 ranks[h]=count;
 if(h==0u){
   var base=0u;
   for(var i=0u;i<group.x;i++){base+=atomicLoad(&cells.totals[i]);}
   groupStart=base;
   if(group.x+1u==guideCount){
     spanList[0]=6u*fibreSpan;
     spanList[1]=base+atomicLoad(&cells.totals[group.x]);
     spanList[2]=0u;spanList[3]=0u;spanList[4]=0u;
   }
 }
 workgroupBarrier();
 for(var step=1u;step<fibresPerCurve;step*=2u){
   let add=select(0u,ranks[h-min(step,h)],h>=step);
   workgroupBarrier();
   ranks[h]+=add;
   workgroupBarrier();
 }
 var o=groupStart+5u+ranks[h]-count;
 for(var i=0u;i<spansPerFibre;i++){
   if(((mask>>i)&1u)==1u){
     spanList[o]=(idx<<8u)+i*fibreSpan*2u;
     o++;
   }
 }
}
fn fibreSlot(i:u32,instance:u32)->vec2u{
 if(scene.key.w>0.&&scene.lens.y<24.){
   if(instance<longCount*spansPerFibre){
      let code=drawnSpans[5u+instance];
      return vec2u(i+(code&255u),code>>8u);
   }
   return vec2u(i,instance-longCount*(spansPerFibre-1u));
 }
 return vec2u(i,instance);
}
@vertex fn strandVS(@builtin(vertex_index) i:u32,@builtin(instance_index) ins:u32)->Strand{
 let slot=fibreSlot(i,ins);
 return combLighting(strandVertex(slot.x,slot.y,false,false));
}
@vertex fn fringeVS(@builtin(vertex_index) i:u32,@builtin(instance_index) ins:u32)->Strand{
 let slot=fibreSlot(i,ins);
 return combLighting(strandVertex(slot.x,slot.y,false,true));
}
// Render a stratified quarter of the fibres from the light. Widen
// each representative to span a texel, conserving optical area.
fn traceFibre(i:u32,ins:u32)->Strand{
 let sample=ins*4u+(ins%4u);
 return strandVertex(i,sample,true,false);
}
@vertex fn strandDepth(@builtin(vertex_index) i:u32,@builtin(instance_index) ins:u32)->@builtin(position) vec4f{
 return scene.lightVP*vec4f(traceFibre(i,ins).world,1.);
}
struct LightFibre{
 @builtin(position) position:vec4f, @location(0) area:f32
}
@vertex fn opacityVS(@builtin(vertex_index) i:u32,@builtin(instance_index) ins:u32)->LightFibre{
 let s=traceFibre(i,ins);
 return LightFibre(scene.lightVP*vec4f(s.world,1.),s.fibre.w);
}
@fragment fn opacityFS(s:LightFibre)->@location(0) vec4f{
 let d=max(0.,(s.position.z-textureLoad(fibreStart,vec2i(s.position.xy),0))*350.);
 let range=vec4f(.063,.176,.59,2.06);
 let layer=1.-smoothstep(layerEnd-range,layerEnd+range,vec4f(d));
 return layer*min(.863,s.area*.743);
}
@fragment fn strandFS(s:Strand)->SurfacePixel{
 return SurfacePixel(shadeFibre(s,false),s.grip);
}
@fragment fn fringeFS(s:Strand)->@location(0) vec4f{
 let w=s.edge.y;
 let cover=clamp(.5*w+.518-abs(s.edge.x),0.,min(1.,w));
 let alpha=cover*(1.-.627*s.edge.z);
 return vec4f(shadeFibre(s,true).rgb,alpha);
}
fn shadeFibre(s:Strand,feather:bool)->vec4f{
 if(scene.stage.z==4.){return paper;}
 let T=normalize(s.tangent);let V=normalize(scene.eye.xyz-s.world);let L=normalize(scene.key.xyz);
 let Vt=normalize(V-T*dot(T,V)+vec3f(.00001));
 let Lt=normalize(L-T*dot(T,L)+vec3f(.00001));
 let N=normalize(Vt+.31*s.fibre.y*cross(T,Vt));
 if(scene.stage.z==3.){return finish(vec3f(.031,.034,.038)*(.57+.36*max(.0,dot(N,L))),s.position.xy);}
 if(scene.stage.z==2.){return vec4f(N*.5+.5,1.);}
 var sh=1.;
 if(feather){
   let q=(scene.lightVP*vec4f(s.world+.041*N,1.)).xyz;
   let uv=q.xy*vec2f(.5,-.5)+.5;
   if(all(abs(q.xy)<vec2f(.996))){
     sh=textureSampleCompareLevel(depth,pcf,uv,q.z-.00076)*
       (.064+.936*transmittance(uv,q.z));
   }
 }else{
   sh=shadow(s.world,N);
 }
 if(scene.stage.z==1.){return finish(vec3f(.28,.257,.232)*(.27+sh*max(.0,dot(N,L))),s.position.xy);}
 let cool=scene.fx.x;
 let light=mix(vec3f(1.12,1.,.87),vec3f(.59,.83,1.13),cool);
 let rim=mix(vec3f(.53,.73,1.),vec3f(1.28,.35,.12),cool);
 // Longitudinal lobes evaluated on the circle. The projected sum
 // of two sines collapses the angular separation of the highlights
 // near grazing incidence. Carry sin and cos of the full angle instead.
 let ci=clamp(dot(T,L),-.99999,.99999);
 let co=clamp(dot(T,V),-.99999,.99999);
 let unitLight=sqrt(1.-ci*ci);
 let viewCos=sqrt(1.-co*co);
 let sinSum=ci*viewCos+co*unitLight;
 let cosSum=unitLight*viewCos-ci*co;
 let cosDiff=sqrt(max(.002,.5+.5*(unitLight*viewCos+ci*co)));
 let az=clamp(dot(Lt,Vt),-1.,1.);
 let halfCos=sqrt(.5+.5*az);
 let root=1.-smoothstep(.062,.284,s.fibre.z);
 let shift=(s.fibre.x-.5)*(.052+.128*root);
 let tilt=.077+shift;
 let tiltLobes=vec3f(-2.,1.,3.87)*tilt;
 let rough=(.928+.166*s.fibre.x+.212*root);
 let widths=vec3f(.152,.121,.231)*rough;
 let longitude=exp((cosSum*cos(tiltLobes)+sinSum*sin(tiltLobes)-1.)/(widths*widths));
 // The cortex absorbs transmitted paths. Seen against the light
 // the shortest one produces a narrow, warmer edge. Integrate over
 // the cross section because one pixel covers several cylinders.
 let fresnel=.0465+.9535*pow(1.-halfCos*cosDiff,5.);
 let incidence=unitLight*inverseSqrt(.226+.774*unitLight*viewCos);
 let reflection=longitude.x*(halfCos+.033)*min(.176,fresnel)*incidence/rough;
 let through=longitude.y*exp(-3.88*(az+1.))*incidence;
 let scatter=longitude.z*(.813-.226*az)*incidence/rough;
 let hue=s.color;
 let absorb=sqrt(hue);
 let fluff=exp(-.272*min(9.,s.fibre.w));
 let exposed=.43+.57*fluff;
 let body=.566+.434*dot(N,L);
 let diffuse=.208+.64*sh+.152*sqrt(sh);
 let edge=(1.-.389*root)*exp((-44.+16.*root)*sq(dot(T,normalize(V+vec3f(.91,.64,-.65)))-.08+shift));
 let cover=(1.124-.311*root)*(.682+.749*s.fibre.x);
 var c=hue*(.244+light*diffuse*unitLight*body)*exposed;
 let shine=(.044+.956*sh)*cover;
 c+=light*shine*(2.113*reflection+.246*scatter*absorb);
 c+=light*through*absorb*vec3f(.86,.717,.601)*(.112+sh*.888)*exposed;
 // The tight band moves with the tangent. A much dimmer, wider
 // response follows the length of the strip. Visibility is evaluated
 // against the moving head and the other locks rather than baked in.
 let l0=normalize(coldPanel-s.world);
 let l1=normalize(honeyPanel-s.world);
 let l2=normalize(rimPanel-s.world);
 let l3=normalize(crossPanel-s.world);
 let src=mat4x3f(l0,l1,l2,l3);
 let angles=T*src;
 let side=N*src;
 let chi=vec4f(co+tilt*2.)+angles;
 let norm=1./(.237+sqrt(max(vec4f(.001),1.-angles*angles)));
 let spec=chi+vec4f(shift*.611);
 let gloss=exp(-31.4*spec*spec)+.141*exp(-5.2*spec*spec)+0.213*exp(-118.*spec*spec);
 let aspect=.221+.913*max(vec4f(.0),side);
 let local=mix(vec4f(.051),sqrt(s.source),.949);
 let response=gloss*local*aspect*norm;
 let ox=mix(vec3f(.451,.666,1.),vec3f(.36,.503,.686),scene.night.x);
 let gold=mix(vec3f(1.,.89,.758),vec3f(1.41,.71,.37),scene.night.x);
 let bounceRgb=s.fill.rgb;
 let room=ox*(.0152*response.x+.0271*response.z)+gold*(.0119*response.y+.0211*response.w);
 let emission=exposed*cover*(1.-.518*root);
 let indirect=mix(vec3f(1.),vec3f(1.244,1.047,.941),0.387*absorb.x*2.);
 c*=1.-0.44*s.fill.w;
 c+=4.741*room*emission*indirect+bounceRgb*(.033+0.526*absorb)*exposed;
 c+=rim*edge*.0053*(.27+.73*s.fibre.x)*local.z;
 if(scene.night.x>0.){
   let side=select(-1.,1.,s.world.x>0.);
   let coolEdge=vec3f(.408,.468,.617);
   let warmEdge=vec3f(1.16,.705,.387);
   let source=normalize(vec3f(side,.27,-.43));
   let specBand=exp(-51.*sq(dot(T,normalize(V+source))-.08+shift));
   let hairLight=pow(max(.0,dot(N,source)+.066),2.);
   let shine=mix(warmEdge,coolEdge,smoothstep(-5.,5.,s.world.x));
   let depthFade=smoothstep(4.,11.,abs(s.world.x-scene.bones[2][3].x-161.*scene.bones[2][1].x));
   let rimShine=(.009+.58*hairLight)*(.13+.87*specBand)*(.36+.8*s.fibre.x);
   c*=vec3f(.641,.646,.664);
   c+=shine*rimShine*(.018+.123*depthFade)*(.226+.774*local.x);
   c+=coolEdge*edge*(.003+.026*depthFade)*s.fibre.x;
   c+=warmEdge*(.2+scene.night.z)*hue*scatter;
 }
 return finish(c*scene.fx.y,s.position.xy);
}

// Camera pass. Depth is sampled before the lens gather to preserve the focal plane.
// All radii scale with resolution so still exports keep the same field of focus.
@group(0) @binding(7) var raw: texture_2d<f32>;
@group(0) @binding(8) var zBuffer: texture_depth_multisampled_2d;
// Resolve the ids and lens-relative depth into one small CPU-readable
// chart. Looking at every MSAA sample preserves subpixel hair and wire.
@group(0) @binding(26) var controls:texture_multisampled_2d<u32>;
@group(0) @binding(27) var<storage,read_write> hitChart:array<u32>;
@compute @workgroup_size(8,8)
fn readControls(@builtin(global_invocation_id) id:vec3u){
 let screen=vec2u(scene.stage.xy);
 let step=max(1u,(max(screen.x,screen.y)+511u)/512u);
 let size=(screen+step-1u)/step;
 if(any(id.xy>=size)){return;}
 let loc=vec2i(min(screen-1u,id.xy*step+step/2u));
 var code=0u;
 var z=1.;
 for(var j=0;j<4;j++){
   let d=textureLoad(zBuffer,loc,j);
   if(d<z){
     code=textureLoad(controls,loc,j).x;
     z=d;
   }
 }
 let linear=1300./(1300.-z*1299.);
 let packed=u32(clamp(32768.+64.*(linear-scene.lens.y),0.,65535.));
 hitChart[id.x+size.x*id.y]=code|(packed<<16u);
}

// Local visibility under the hair, at the collar and between moving
// surfaces. Reconstruct positions from the actual lens, in centimetres.
// Use the shorter of each pair of neighbours at depth discontinuities.
fn focusPixels()->f32{
 return .5*scene.stage.y*length(vec3f(scene.vp[0].y,scene.vp[1].y,scene.vp[2].y));
}
fn zcm(p:vec2i)->f32{
 return 1300./(1300.-textureLoad(zBuffer,clamp(p,vec2i(0),vec2i(scene.stage.xy)-1),0)*1299.);
}
fn slope(z:f32,p:vec2i,a:vec2i)->f32{
 let hi=z-zcm(p+a);let lo=zcm(p-a)-z;
 return select(hi,lo,abs(lo)<abs(hi));
}
@fragment fn obscurance(@builtin(position) pixel:vec4f)->@location(0) vec2f{
 let p=vec2i(pixel.xy);
 let z=zcm(p);
 if(z>1160.||scene.stage.z!=0.){return vec2f(0.,z);}
 let focus=focusPixels();
 let dx=slope(z,p,vec2i(1,0));
 let dy=slope(z,p,vec2i(0,1));
 let ray=vec3f((scene.stage.xy*.5-pixel.xy)/focus,1.);
 let spacing=z/focus;
 let n=cross(ray*dx+vec3f(spacing,0.,0.),ray*dy+vec3f(0.,spacing,0.));
 let N=normalize(n+vec3f(0.,0.,1e-12));
 // Use an interleaved spiral with a dense centre to preserve creases
 // close to the camera. Offset falloff is independent of resolution.
 let turn=fract(52.982*fract(dot(pixel.xy,vec2f(.06711056,.00583715))))*6.283185;
 let radius=clamp(5.41/spacing,4.8,132.);
 let limit=max(3.72,radius*spacing*1.54);
 let bias=.021+min(.044,.28*spacing);
 var sum=0.;
 for(var i=0;i<18;i++){
   let u=(f32(i)+.639)/18.;
   let phi=f32(i)*2.399963+turn;
   let delta=vec2i(round(vec2f(cos(phi),sin(phi))*(1.29+u*u*radius)));
   let d=zcm(p+delta);
   let diff=ray*(z-d)+vec3f(vec2f(delta)*(d/focus),0.);
   let r2=dot(diff,diff);
   let cs=max(0.,dot(N,diff)*inverseSqrt(max(.0001,r2))-bias);
   let range=max(0.,1.-r2/(limit*limit));
   sum+=cs*range*range;
 }
 return vec2f(min(1.,sum*.192),z);
}
@group(0) @binding(13) var localShade:texture_2d<f32>;
fn shadowInContact(p:vec2i,z:f32)->f32{
 if(z>1160.){return 0.;}
 let spread=max(.043,3.1*z/focusPixels());
 var sum=0.;var total=0.;
 for(var y=-1;y<=1;y++){
   for(var x=-1;x<=1;x++){
     let s=textureLoad(localShade,clamp(p+vec2i(x,y),vec2i(0),vec2i(scene.stage.xy)-1),0).xy;
     let spatial=1.-.22*f32(x*x+y*y);
     let k=spatial/(1.+sq((z-s.y)/spread));
     sum+=s.x*k;total+=k;
   }
 }
 return sum/max(.001,total);
}
fn fetchImage(uv:vec2f)->vec3f{return textureSampleLevel(raw,samp,uv,0.).rgb;}
// Depth-aware screen-space diffusion. Sample two rings at constant physical
// radii, measured in centimetres. Each colour channel has a different falloff.
// A depth discontinuity or non-skin sample stops transport across silhouettes.
fn diffuseSkin(uv:vec2f,rawColor:vec4f,depthCM:f32)->vec3f{
 let coverage=(1.-rawColor.a)*smoothstep(.31,.48,rawColor.a);
 let pixelsPerCM=focusPixels()/max(3.,depthCM);
 let r=min(23.,pixelsPerCM*.329);
 let amount=coverage*smoothstep(.67,3.,r);
 if(amount<.006){return rawColor.rgb;}
 let local=rawColor.rgb*rawColor.rgb;
 var accum=local*vec3f(.21,.47,.58);
 var weights=vec3f(.21,.47,.58);
 for(var i=0;i<14;i++){
   let phi=f32(i)*2.399963;
   let far=i>=7;
   let offset=r*select(.304,.967,far)*vec2f(cos(phi),sin(phi));
   let coord=uv+offset/scene.stage.xy;
   let neighbor=textureSampleLevel(raw,samp,coord,0.);
   let dp=clamp(vec2i(coord*scene.stage.xy),vec2i(0),vec2i(scene.stage.xy)-1);
   let z=1300./(1300.-textureLoad(zBuffer,dp,0)*1299.);
   let delta=(z-depthCM)/select(.228,.546,far);
   let k=select(vec3f(.071,.068,.06),vec3f(.058,.015,.008),far);
   let valid=(1.-neighbor.a)*smoothstep(.31,.48,neighbor.a)/(1.+delta*delta);
   let w=k*valid;
   accum+=neighbor.rgb*neighbor.rgb*w;
   weights+=w;
 }
 let scattered=accum/weights;
 // Preserve most of a sharp, bright reflection from the surface film.
 let spec=clamp((local.x-scattered.x)*5.,0.,.82);
 return sqrt(mix(local,scattered,amount*(1.-spec)));
}
fn develop(pixel:vec4f,take:f32)->vec4f{
 let size=scene.stage.xy;
 let uv=pixel.xy/size;
 let original=textureSampleLevel(raw,samp,uv,0.);
 if(scene.stage.z!=0.){return vec4f(original.rgb,1.);}
 // The exterior is filtered in its own plates. An MSAA pixel here may
 // contain one hair and three sky samples. Blurring the resolved colour
 // as if all four were distant painted a bright double contour on skin
 // and a dark echo of the boots into the floor.
 let pos=vec2i(pixel.xy);
 let z0=textureLoad(zBuffer,pos,0);
 let z1=textureLoad(zBuffer,pos,1);
 let z2=textureLoad(zBuffer,pos,2);
 let z3=textureLoad(zBuffer,pos,3);
 let fore=min(min(z0,z1),min(z2,z3));
 let back=max(max(z0,z1),max(z2,z3));
 let z=1300./(1300.-fore*1299.);
 let color=diffuseSkin(uv,original,z);
 let focus=max(2.,scene.lens.z);
 let cine=scene.night.x;
 let noiseAt=hash(pixel.xy+floor(scene.night.y*24.));
 let coc=clamp((abs(z-focus)-min(2.4,focus*.042))/max(z,5.),0.,1.);
 // With a fixed iris diameter, defocus also falls with subject distance.
 let aperture=scene.lens.w*min(1.,123./focus);
 let radius=select(min(.009,coc*.032)*aperture,0.,back>=.999998);
 let res=vec2f(size.y/size.x,1.);
 var c=color;
 var bloom=vec3f(0.);
 let rot=hash(pixel.xy)*6.28+take*2.399963;
 if(radius*size.y>.22){
   var sum=color*color;
   var weight=1.;
   let fade=smoothstep(.22,1.72,radius*size.y);
   let reaches=max(.29,z*radius*5.31);
   for(var i=0;i<20;i++){
     let f=f32(i);
     let angle=f*2.39996+rot;
     let v=vec2f(cos(angle),sin(angle))*res;
     let samplePoint=uv+v*sqrt((f+.5)*.05)*radius;
     let q=clamp(vec2i(samplePoint*size),vec2i(0),vec2i(size)-1);
     // A nearer, in-focus surface occludes this disk. A tap on the
     // set behind the actor must not leak through her silhouette either.
     let sampleZ=textureLoad(localShade,q,0).y;
     let nearer=smoothstep(.0,reaches*1.5,z-sampleZ);
     let obscures=1.-smoothstep(.0,reaches*2.,abs(sampleZ-focus));
     let keep=(1.-nearer*obscures)*(1.-smoothstep(1020.,1150.,sampleZ));
     let tap=fetchImage(samplePoint);
     let highlight=1.+1.3*max(0.,dot(tap,tap)-1.);
     sum+=tap*tap*(highlight*keep);
     weight+=highlight*keep;
   }
   c=sqrt(mix(color*color,sum/weight,fade));
 }
 if(cine>0.){
   for(var i=0;i<12;i++){
     let f=f32(i);
     let angle=f*2.39996+rot;
     let v=vec2f(cos(angle),sin(angle))*res;
     let halo=fetchImage(uv+v*(.0013+.023*sq(f/12.)));
     bloom+=max(vec3f(0.),halo-.74)/12.;
   }
 }
 let occ=shadowInContact(vec2i(pixel.xy),z);
 let matte=1.-.63*smoothstep(.62,1.,max(c.x,max(c.y,c.z)));
 let energy=matte*(.348+.652*smoothstep(.22,.92,original.a))*(1.-.7*smoothstep(.001,.005,radius));
 c*=1.-vec3f(.448,.529,.571)*occ*energy;
 let xy=uv-.5;
 let falloff=1.-.46*dot(xy,xy);
 let lum=dot(c,vec3f(.24,.679,.081));
 let desat=mix(c,vec3f(lum),.103);
 let coolShadow=vec3f(.002,.013,.021)*sq(1.-lum);
 let halation=bloom*vec3f(.29,.18,.148);
 c=mix(c,(mix(c,desat,.62)+coolShadow*.261+halation*.69)*mix(.852,falloff,.817),cine);
 c+=vec3f((noiseAt-.5)*(.003+.008*cine)*.94);
 return vec4f(c,1.);
}

// Feed the same scene into the interactive display and the still
// camera. Accumulate radiance before returning to the display curve.
@fragment fn grade(@builtin(position) pixel:vec4f)->@location(0) vec4f{
 return develop(pixel,0.);
}
@fragment fn exposeFilm(@builtin(position) pixel:vec4f)->@location(0) vec4f{
 let c=develop(pixel,scene.eye.w-1.);
 return vec4f(c.rgb*c.rgb,1.);
}
@group(0) @binding(30) var exposures:texture_2d<f32>;
@fragment fn resolveFilm(@builtin(position) pixel:vec4f)->@location(0) vec4f{
 let sum=textureLoad(exposures,vec2i(pixel.xy),0);
 return vec4f(sqrt(max(vec3f(0.),sum.rgb/max(1.,sum.a))),1.);
}


// Low-frequency local visibility for the studio lights. Rebuild a
// small radiance volume in the moving pelvic frame from the same
// positions the camera receives. This keeps the narrow reflection of
// a hand in the jacket even as the whole figure turns in Zero G.
@group(0) @binding(31) var<storage,read_write> fieldBits:array<atomic<u32>>;
@group(0) @binding(32) var litBody:texture_3d<f32>;
@group(0) @binding(33) var bodyOut:texture_storage_3d<rgba8unorm,write>;
@group(0) @binding(34) var<storage,read> samples:array<u32>;
@group(0) @binding(35) var volumeSampler:sampler;
const cage=vec3u(96,192,96);
const cellSize=1.04;
fn fieldDirection(r:vec3f)->vec3f{
 let M=scene.bones[0];
 return vec3f(dot(M[0].xyz,r),dot(M[1].xyz,r),dot(M[2].xyz,r));
}
fn cellPoint(p:vec3f)->vec3f{
 let x=fieldDirection(p-scene.bones[0][3].xyz)-vec3f(0.,89.,4.);
 return x/cellSize+.5*vec3f(cage);
}
fn fieldIndex(p:vec3u)->u32{
 return p.x+cage.x*(p.y+cage.y*p.z);
}
fn splatLight(p:vec3f,energy:vec3f,alpha:f32){
 let c=cellPoint(p)-.5;
 if(any(c<vec3f(0.))||any(c>=vec3f(cage)-1.)){return;}
 let lo=vec3u(c);
 let f=fract(c);
 let pigment=pack4x8unorm(vec4f(sqrt(max(energy,vec3f(.0))),0.));
 // Coverage is the high byte, so coincident surfaces keep the
 // strongest sample. Density of the tessellation does not add light.
 for(var i=0u;i<8u;i++){
   let step=(vec3u(i)>>vec3u(0u,1u,2u))&vec3u(1u);
   let delta=f-vec3f(step);
   let d=dot(delta,delta);
   if(d>1.14){continue;}
   let weight=1.-smoothstep(.029,1.14,d);
   atomicMax(&fieldBits[fieldIndex(lo+step)],pigment|(u32(255.*alpha*weight)<<24u));
 }
}
@compute @workgroup_size(128)
fn deposit(@builtin(global_invocation_id) id:vec3u){
 let key=id.x;
 if(key<arrayLength(&samples)){
   let v=samples[key];
   let a=patternVertex(v);
   let m=u32(a.p.w);
   let b=u32(a.n.w);
   let s=scene.bones[b];
   var p=(s*vec4f(a.p.xyz,1.)).xyz;
   var n=(s*vec4f(a.n.xyz,0.)).xyz;
   if(isGarment(v)){
     let base=u32(scene.range.x);
     p=garment[v-base].xyz;
     let q=neighbors[v];
     if(q.x!=0u){
       let x=garment[q.x-base].xyz-garment[q.y-base].xyz;
       let y=garment[q.z-base].xyz-garment[q.w-base].xyz;
       let norm=cross(x,y);
       n=norm*inverseSqrt(max(1.e-9,dot(norm,norm)));
     }
   }else if(facialSkin(a.p.w)){
     let base=skinSlot(0u);
     p=garment[v+base].xyz;
     let q=neighbors[v];
     let x=garment[base+q.x].xyz-garment[base+q.y].xyz;
     let y=garment[base+q.z].xyz-garment[base+q.w].xyz;
     let norm=cross(x,y);
     if(dot(norm,norm)>1.e-16){n=normalize(norm);}
   }else if(a.tex.z>0.){
     p=jointPoint(a.p.xyz,b,u32(a.c.w),a.tex.z);
   }
   let skin=m==1u||m==2u||m==11u;
   let tint=select(a.c.rgb*a.c.rgb,vec3f(.595,.302,.162),skin);
   // The bouncing surface must itself receive the light. Sample the
   // same moving fibre transmission and shadow depth as the camera.
   let q=(scene.lightVP*vec4f(p+.091*n,1.)).xyz;
   let uv=.5+q.xy*vec2f(.5,-.5);
   var sun=1.;
   if(all(abs(q.xy)<vec2f(.992))){
     let z=textureLoad(depth,vec2i(uv*vec2f(textureDimensions(depth))),0);
     sun=(1.-smoothstep(.00053,.0048,q.z-z))*transmittance(uv,q.z);
   }
   let key=mix(vec3f(1.059,1.,.918),vec3f(.69,.836,1.28),scene.fx.x);
   let lum=(.146+.108*max(.0,n.y))+.807*max(.0,dot(n,scene.key.xyz))*sun*key;
   let energy=tint*lum+vec3f(.007,.011,.015);
   splatLight(p,energy,1.);
   return;
 }
 // The moving rods represent the loose lengths. They are absent
 // when the hair is pinned.
 if(scene.key.w<0.){return;}
 let i=key-arrayLength(&samples);
 let j=i/4u;
 if(j>=nodeCount||j%pointsPerCurve==0u){return;}
 let f=(f32(i%4u)+.5)*.25;
 let c=mix(hair.points[j-1u],hair.points[j],f);
 splatLight(c.xyz,vec3f(.014,.007,.005),.786);
}
@compute @workgroup_size(8,4,4)
fn receiveLight(@builtin(global_invocation_id) p:vec3u){
 if(any(p>=cage)){return;}
 let raw=unpack4x8unorm(atomicLoad(&fieldBits[fieldIndex(p)]));
 let a=min(1.,1.092*raw.w);
 textureStore(bodyOut,p,vec4f(raw.xyz*raw.xyz*a,a));
}
@compute @workgroup_size(4,4,4)
fn diffuseLight(@builtin(global_invocation_id) p:vec3u){
 if(any(p>=textureDimensions(bodyOut))){return;}
 var sum=vec4f(0.);
 for(var i=0u;i<8u;i++){
   let f=(vec3u(i)>>vec3u(0u,1u,2u))&vec3u(1u);
   sum+=textureLoad(litBody,2u*p+f,0);
 }
 // A wider cell also spans twice the depth. Account for the added
 // path through the shell, then weight its colour by transmittance.
 let a=sum.w*.125;
 let weight=.125*(1.694-.694*a);
 textureStore(bodyOut,p,sum*weight);
}

// March front-to-back in filtered, premultiplied light. The cone is
// narrow on the coated panels and opens up along the bias of a knit.
fn receiveCone(origin:vec3f,ray:vec3f,start:f32,spread:f32)->vec4f{
 var through=1.;
 var tone=vec3f(0.);
 var d=start;
 for(var j=0;j<15;j++){
   let diam=max(1.,.63+d*spread);
   let q=origin+ray*d;
   let edge=min(q,vec3f(cage)-q);
   let fade=clamp(min(edge.x,min(edge.y,edge.z))/diam,0.,1.);
   if(fade<=0.){break;}
   let t=textureSampleLevel(litBody,volumeSampler,q/vec3f(cage),log2(diam));
   let w=through*fade;
   tone+=w*t.rgb;
   through-=w*t.a;
   if(through<.043||d>49.){break;}
   d+=max(diam*.86,.164*d);
 }
 return vec4f(tone,through);
}
fn returnLight(p:vec3f,N:vec3f,R:vec3f,width:f32)->vec4f{
 let v=fieldDirection(N);
 let r=fieldDirection(R);
 let z=cellPoint(p);
 // A normal offset avoids sampling the originating facet at
 // grazing angles, without dropping nearby inter-surface contact.
 let b=z+v*1.053;
 return receiveCone(b,r,1.02,clamp(.113+width*1.228,.114,.558));
}

// A wide cone collects low-frequency indirect irradiance. Stop once
// its footprint exceeds the width of a forearm. Illuminate the folded
// side independently of the sharp reflected image.
fn bounceCone(z:vec3f,axis:vec3f)->vec4f{
 var T=1.;
 var L=vec3f(0.);
 var d=1.356;
 for(var i=0;i<5;i++){
   let span=1.131+.811*d;
   let q=z+axis*d;
   let edge=min(q,vec3f(cage)-q);
   let fade=smoothstep(.1,1.4,min(edge.x,min(edge.y,edge.z))/span);
   let s=textureSampleLevel(litBody,volumeSampler,q/vec3f(cage),log2(span));
   let weight=fade*T/(1.+.00232*d*d);
   L+=weight*s.rgb;
   T-=weight*s.a;
   d+=.781*span;
 }
 return vec4f(L,1.-T);
}
fn returnDiffuse(p:vec3f,N:vec3f)->vec4f{
 let v=fieldDirection(N);
 let z=cellPoint(p)+v*1.08;
 return bounceCone(z,v);
}
