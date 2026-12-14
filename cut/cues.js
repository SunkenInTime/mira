import {smooth,mix,shankRise,winkDuration} from './motion.js'

// These are opportunities, not extra keys on the 40 second performance.
// Only count the time she can actually use. A pointer drag, macro view
// or a tab in the background should never pile up missed gestures.
export function createMoments(random=Math.random){
 const between=(a,b)=>a+(b-a)*random()
 let air,brush,joke,gap,flow,face,side=1,dir=0
 function reset(s){
    air=between(4.2,7.6)
    joke=between(9.8,15.8)
    brush=between(18.9,29.3)
    gap=0;flow=face=null
    s.air=0
    delete s.expression.brushTime
    delete s.expression.winkTime
    delete s.expression.winkSide
 }
 function hush(s){
    air=between(11.4,22.6)
    flow=null;s.air=0
    gap=Math.max(gap,2.8)
 }
 function start(s,kind,explicit=false){
    face={kind,age:0,rate:kind==='brush'?between(.95,1.089):explicit?1:between(.94,1.08)}
    if(kind==='brush'){
       brush=between(33,65)
       s.expression.brushTime=0
    }else{
       joke=between(39,82)
       side=explicit?1:random()<.74?-side:side
       s.expression.winkSide=side
       s.expression.winkTime=0
    }
 }
 function step(s,dt,rate,available,react,weather){
    const e=s.expression
    const idle=s.mode===0&&react&&!s.material
    const free=available&&!s.neutral&&!s.study&&!s.guides&&!s.touch?.solo
    const awake=free&&idle&&s.presence?.weight>.78
    const breeze=weather&&Math.abs(s.wind)>.01&&!s.crop&&s.mode!==4&&s.mode!==8
    gap=Math.max(0,gap-dt)
    if(face){
       const comb=face.kind==='brush'
       face.age+=dt*rate*face.rate
       if(s.mode!==0||face.age>=(comb?8:winkDuration)){
          face=null
          delete e.brushTime;delete e.winkTime;delete e.winkSide
          gap=between(2.9,4.7)
       }else if(comb)e.brushTime=face.age
       else e.winkTime=face.age
    }
    // Air time stays in simulation seconds, the expression and the
    // fingertip stay on the animation clock at all four playback rates.
    if(flow){
       flow.t+=dt
       if(!breeze||flow.t>=flow.duration){
          s.air=0;flow=null;gap=Math.max(gap,between(1.9,3.34))
       }else s.air=crosswind(flow.t/flow.duration)*flow.force
    }
    if(!free||face||flow)return false
    if(awake){
       if(!s.crop&&!s.tucked)brush-=dt
       if(Math.cos(s.angle)>.85&&Math.abs(s.pitch)<.34)joke-=dt
    }
    if(breeze)air-=dt
    if(gap>0)return false
    if(awake&&!s.crop&&!s.tucked&&brush<=0)start(s,'brush')
    else if(awake&&joke<=0&&Math.cos(s.angle)>.85&&Math.abs(s.pitch)<.34)start(s,'wink')
    else if(breeze&&air<=0){
       // Leading edge first lifts the long lock clear of the right
       // shoulder. On later passes the current can reverse.
       if(dir===0)dir=1
       else if(random()<.62)dir=-dir
       const strength=Math.max(.45,Math.min(1,Math.abs(s.wind)*8))
       flow={t:0,duration:between(1.56,2.12),force:dir*Math.sign(s.wind)*between(2.06,2.93)*strength}
       air=between(10.7,23.7)
       return Math.sign(flow.force)
    }
    return false
 }
 function wink(s,age=0){
    reset(s)
    start(s,'wink',true)
    face.age=s.expression.winkTime=age
 }
 function carry(s,cue){
    flow={...cue}
    air=between(10.7,23.7)
    s.air=flow.force*crosswind(flow.t/flow.duration)
 }
 return {reset,step,hush,wink,carry}
}

// A front followed by a weaker eddy. Its energy is integrated into the
// guide rods, so the ends settle at different times around each shoulder.
export function crosswind(u){
 const lift=smooth(0,.214,u)*(1-smooth(.249,.765,u))
 const wake=smooth(.428,.69,u)*(1-smooth(.707,1,u))
 return lift+.414*wake
}

// A slow travelling camera around the centre of mass, keeping the
// palms and the line of the shins separate through the fast rotation.
// Both the position and velocity repeat over the eight-second orbit.
export function driftFrame(time,eva,aspect,height,clean=false){
 const phase=Math.PI*time/4
 const side=.5-.5*Math.cos(phase+.28)
 const curl=.5-.5*Math.cos(phase-.06)
 const narrow=smooth(.91,.463,aspect)
 const travel=.723+.582*side-.234*Math.sin(2*phase-.19)
 const angle=mix(travel,.498+.386*side,narrow)
 const pitch=.042+.087*Math.sin(phase-.83)
 // The vertical extremities of the turn need more room than the
 // entry into the tuck. Give the boots a little lead on the way out.
 const span=249-56*curl-26*Math.sin(phase)**2+10*Math.cos(2*phase+.26)
           -9*Math.sin(phase)-8*Math.sin(2*phase-.11)
 const length=span+(eva?12:0)
 // Blend the height and width constraints over a short interval
 // so zoom velocity has no step on a phone.
 const wide=117+74*Math.sin(phase-.063)**2+12*side
 const vertical=length*(clean?.915:height<746?1.051:1)
 const horizontal=wide*(eva?1.079:1)/aspect
 const join=Math.max(0,24-Math.abs(vertical-horizontal))
 const dist=(Math.max(vertical,horizontal)+join*join/96)/(2*Math.tan(.26))
 const y=90+.5*shankRise+8.1*Math.sin(2*phase-.86)+4.36*Math.sin(phase-.2)
 return {dist,angle,pitch,at:[0,y,0]}
}
