import {gestureTracks} from './gesture-tracks.js'

// Differences from Mira's blocking, fitted independently for the two suits.
// Root and chest each have a displacement and an axis-angle rotation.
// Next are three neck angles. Each arm has a movable shoulder and three
// rotation vectors for upper arm, forearm and palm, left arm first.
// Duplicate zeros at the ends of the bake keep both position and velocity
// continuous at a hand contact. Do not move contacts with a playback timer.
export function gestureAt(mode,time,eva,weight=0,clock=time){
 // The two idle clocks meet while the viewer fades into a live response.
 // Blend in joint space, before rebuilding limbs at their fixed lengths.
 if(mode!==0||weight<=0)return sample(mode,time,eva)
 const live=sample('live',clock,eva)
 if(weight>=1)return live
 const loop=sample(0,time,eva)
 if(!loop&&!live)return null
 const result=loop??live
 for(let j=0;j<result.length;j++)
   result[j]=(loop?.[j]??0)*(1-weight)+(live?.[j]??0)*weight
 return result
}

function sample(mode,time,eva){
 const beats=gestureTracks[+eva]?.[mode]
 if(!beats)return null
 let out=null
 for(const [start,end,track] of beats){
   if(time<=start||time>=end)continue
   const last=track.length-1,x=last*(time-start)/(end-start)
   const i=Math.min(last-1,Math.floor(x)),u=x-i
   const a=track[Math.max(0,i-1)],b=track[i],c=track[i+1],d=track[Math.min(last,i+2)]
   if(!out)out=new Float64Array(b.length)
   // A uniform cubic B-spline keeps acceleration continuous at the
   // transitions even at a high refresh rate or in slow motion.
   const A=(1-u)**3/6,B=(4-6*u*u+3*u*u*u)/6,D=u*u*u/6,C=1-A-B-D
   for(let j=0;j<b.length;j++){
     const t=A*a[j]+B*b[j]+C*c[j]+D*d[j]
     const distance=j<12?j%6<3:j>=15&&(j-15)%12<3
     out[j]+=t*(distance?.001:.0001)
   }
 }
 return out
}

// Rotate by a world-space exponential map, without an Euler order or
// normalizing a tiny rotation axis. Preserve length even between frames.
export function gestureTurn(track,j,p,gain=1){
 const x=track[j]*gain,y=track[j+1]*gain,z=track[j+2]*gain
 const a=x*x+y*y+z*z
 if(a===0)return p
 const angle=Math.sqrt(a)
 const s=a<1e-7?1-a/6:Math.sin(angle)/angle,c=a<1e-7?.5-a/24:(1-Math.cos(angle))/a
 const [u,v,w]=p
 const dx=y*w-z*v,dy=z*u-x*w,dz=x*v-y*u
 return [u+s*dx+c*(y*dz-z*dy),v+s*dy+c*(z*dx-x*dz),w+s*dz+c*(x*dy-y*dx)]
}
