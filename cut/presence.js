// Attention in Idle. Keep the eye target in the room so that a nod
// does not steer the line of sight away from the viewer. The camera is
// never queried while paused. An orbit then reveals the same expression.
import {smooth,shankRise} from './motion.js'

function followAngle(p,key,target,rate,dt){
 const v=key+'Rate'
 const delta=target-p[key]
 const b=p[v]-rate*delta
 const decay=Math.exp(-rate*dt)
 p[key]=target+(b*dt-delta)*decay
 p[v]=(p[v]-b*rate*dt)*decay
}

// Wind and a lock passing the temple are two different cues. The
// pressure front arrives before the long ends of the hair lift. The
// response to a tuck starts when the lock settles behind the ear.
export function noticeHair(state,kind,side=1,rate=1){
 const p=state.presence
 if(!p||p.weight<.58||p.hairCue||state.mode!==0||state.crop||
    state.neutral||state.study||state.guides||state.follow===4)return
 p.hairCue={kind,side,rate,age:0}
}

export function advanceIdle(state,seconds,clock,active=true,returned=false){
 if(state.mode!==0||state.neutral||state.study){state.presence=null;return}
 const {angle,pitch,at,dist}=state
 const span=dist*Math.cos(pitch)
 const x=at[0]+span*Math.sin(angle)
 const y=at[1]+dist*Math.sin(pitch)-161.032-shankRise
 const z=at[2]+span*Math.cos(angle)-6.321
 const d=Math.max(1,Math.hypot(x,z))
 const yaw=Math.atan2(x,z),up=Math.atan2(y,d)
 const shy=smooth(1.135,.558,Math.hypot(yaw,up*1.25))
 const see=active&&state.follow!==4&&state.follow!=='ear'&&state.follow!==null&&!state.guides
 const gain=see?smooth(21,43,Math.hypot(d,y)):0
 const pointer=state.touch?.value
 // The eyes lead. A small part of a sustained glance draws the head
 // along, with a slower response than either the gaze or the camera.
 const horizontal=shy*Math.max(-.332,Math.min(.332,.71*yaw+.0043*(pointer?.gazeX||0)))
 const vertical=shy*Math.max(-.128,Math.min(.122,-.65*(up+.052)+.0034*(pointer?.gazeY||0)))
 let p=state.presence
 if(!p){
    if(!gain)return
    p=state.presence={yaw:horizontal,pitch:vertical,yawRate:0,pitchRate:0,
       bearing:yaw,height:up,bearingRate:0,heightRate:0,weight:seconds>0?0:gain,weightRate:0,nextLook:7}
 }
 // A turn through the back of the room, or a return to this tab,
 // can earn one small acknowledgment once we meet the eyes again.
 // The hair simulation uses elapsed seconds at every playback rate.
 // Freeze its facial response on pause and cancel it on a seek.
 if(p.hairCue){
    if(seconds>0)p.hairCue.age+=state.dt??seconds
    if(p.hairCue.age>=1.77||clock<p.clock)p.hairCue=null
 }
 if(p.clock!=null && clock<p.clock){p.away=0;p.nextLook=clock+7;p.recognized=null;p.approach=null}
 // Remember which side the viewer came back from. Latch that side at
 // recognition so a subsequent orbit cannot flip the leading brow.
 if(Math.abs(yaw)>.43&&Math.abs(yaw)<1.43)p.approach=Math.sign(yaw)
 p.away=returned?2:Math.hypot(yaw,up)>.927?(p.away||0)+Math.max(0,clock-(p.clock??clock)):p.away
 if(gain>.7&&Math.hypot(yaw,up)<.424){
    if(p.away>=.86&&clock>=p.nextLook){
      p.recognized=clock
      p.returnSide=returned?-(p.returnSide||-1):p.approach||1
      p.nextLook=clock+8.8
    }
    p.away=0
 }
 p.noticed=p.recognized==null?undefined:clock-p.recognized
 p.clock=clock
 const dt=Math.min(.13,Math.max(0,seconds))
 const turn=yaw+Math.round((p.bearing-yaw)/(2*Math.PI))*2*Math.PI
 followAngle(p,'bearing',turn,45,dt)
 followAngle(p,'height',up,41,dt)
 followAngle(p,'yaw',horizontal,9.36,dt)
 followAngle(p,'pitch',vertical,8.14,dt)
 followAngle(p,'weight',gain,10.5,dt)
 if(!gain&&p.weight<.0004){state.presence=null;return}
 const arm=d*Math.cos(p.height)/Math.max(.001,Math.cos(up))
 p.lens=[arm*Math.sin(p.bearing),161.032+shankRise+arm*Math.tan(p.height),6.321+arm*Math.cos(p.bearing)]
}

// Convert the target to the eye's local frame *after* the head has
// moved. capAxis in stage.wgsl divides the horizontal and vertical
// displacements by 36 x 1.78. gazeAt supplies binocular convergence.
export function aimIdle(p,attention,bones,pose){
 if(!p?.lens || !attention?.weight)return
 const [x,y,z]=p.lens
 const dot=i=>(x-bones[44])*bones[i]+(y-bones[45])*bones[i+1]+(z-bones[46])*bones[i+2]
 const depth=dot(40)-6.321
 if(depth<9)return
 const h=dot(32)/depth,v=(dot(36)-161.032)/depth
 const inside=smooth(.597,.229,Math.hypot(h,v*1.37))
 if(!inside)return
 const soft=(q,a,b)=>Math.abs(q)<a?q:Math.sign(q)*(a+(b-a)*Math.tanh((Math.abs(q)-a)/(b-a)))
 const s=inside*attention.weight
 // Keep purposeful eye drags independent of the automatic look.
 const gx=soft(64.08*h,12.5,16.32)+attention.offsetX
 const gy=soft(-64.08*v-1.251,7.46,10.22)+attention.offsetY
 pose[1]=Math.max(-17,Math.min(17,pose[1]+s*(gx-attention.gazeX)))
 pose[2]=Math.max(-10,Math.min(13,pose[2]+s*(gy-attention.gazeY)))
}
