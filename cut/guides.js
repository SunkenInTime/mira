// Keep the exact same lens in the movement study and the 3D viewer.
// At boot height, allow for the full length of a step plus the toe box.
export function strideLens(lane,eva){
 const [az,tilt,y,z,span,key]=[
    [90,.028,87,3,194,46],
    [0,.008,84,1,206,-42],
    [-149,.049,85,0,206,-194],
    [-74,.146,54,4,157,-116]
 ][lane]
 const dist=lane===3?379:515
 const width=span*.72
 return {angle:az*Math.PI/180,pitch:tilt,at:[0,y,z],span,width,dist,
     light:(key+180+360)%360-180,fov:2*Math.atan(.5*span/dist),eva}
}

// Derive the plane of each fabric section after deformation. For a closed
// ring the sum of cross products gives its vector area. Its intersection
// with the view plane gives the dimension axis, even on a rotated leg.
// Distances use the 3D vertices. Perspective is only used to place the marks.
export function sectionsOf({rows,coords:p,vp:q,pelvis,soleUp},w,h,left=false){
 const names=['Chest','Waist','Hips','Thigh','Knee','Calf','Sole']
 const sections=names.map((name,key)=>({name,key,indices:[]}))
 const sideView=-(q[3]*pelvis[0]+q[7]*pelvis[1]+q[11]*pelvis[2])
 const rightView=q[0]*pelvis[0]+q[4]*pelvis[1]+q[8]*pelvis[2]
 const side=(Math.abs(sideView)>.2?sideView:rightView*(left?-1:1))>0?1:-1
 let offset=0
 for(const {key,side:s,count,hoop} of rows){
   const end=offset+count
   if(key>=3&&side!==s){offset=end;continue}
   const ids=sections[key].indices
   if(hoop){
     for(let i=offset;i<end;i+=hoop)ids.push(4*(i+17))
     for(let i=end-hoop;i>=offset;i-=hoop)ids.push(4*(i+51))
   }else if(key<3&&s>0){
     for(let i=end-1;i>=offset;i--)ids.push(4*i)
   }else for(let i=offset;i<end;i++)ids.push(4*i)
   offset=end
 }
 const out=[]
 for(const {key,name,indices} of sections){
   let nx=0,ny=0,nz=0,i=indices[indices.length-1]
   // A raised heel has a sloped footbed. Use its own support frame
   // so a profile reading reports horizontal reach, not arc length.
   if(key===6)[nx,ny,nz]=soleUp[+(side>0)]
   else for(const j of indices){
     nx+=p[i+1]*p[j+2]-p[i+2]*p[j+1]
     ny+=p[i+2]*p[j]-p[i]*p[j+2]
     nz+=p[i]*p[j+1]-p[i+1]*p[j]
     i=j
   }
   let a=ny*q[11]-nz*q[7],b=nz*q[3]-nx*q[11],c=nx*q[7]-ny*q[3]
   if(Math.hypot(a,b,c)<.041*Math.hypot(nx,ny,nz)){a=q[0];b=q[4];c=q[8]}
   const scale=(q[0]*a+q[4]*b+q[8]*c<0?-1:1)/(Math.hypot(a,b,c)||1)
   a*=scale;b*=scale;c*=scale
   let lo=Infinity,hi=-Infinity,hidden=false,x1,y1,x2,y2
   for(const j of indices){
     const x=p[j],y=p[j+1],z=p[j+2]
     const along=x*a+y*b+z*c
     if(along>=lo&&along<=hi)continue
     const d=x*q[3]+y*q[7]+z*q[11]+q[15]
     if(d<=1){hidden=true;break}
     const u=.5*w*(1+(x*q[0]+y*q[4]+z*q[8]+q[12])/d)
     const v=.5*h*(1-(x*q[1]+y*q[5]+z*q[9]+q[13])/d)
     if(along<lo){lo=along;x1=u;y1=v}
     if(along>hi){hi=along;x2=u;y2=v}
   }
   if(hidden)continue
   if(x1>x2){[x1,x2]=[x2,x1];[y1,y2]=[y2,y1]}
   out.push({key,name,x1,y1,x2,y2,span:hi-lo})
 }
 return out
}

// The drawing uses CSS pixels. An offscreen 4K frame gets the same layout
// with the lines and type rasterised again at its own output resolution.
export function drawGuides(ctx,frame,w,h,print=false){
 const {min,max,abs}=Math
 const wide=w/h>1.12&&w>=760,narrow=h>=550&&(w<560||w/h<.8),left=w<=740||w/h<=.8
 const z=min(1.36,max(.89,h/926),max(.89,w/1210)),pad=8*z
 const top=print?12*z:min(h*.27,h<=610?(w<550?82:56):left?108:80)
 const bottom=h-(print?12*z:h<=610?58:w<=530?110:left?88:121)
 const rowHeight=(narrow?31:22)*z
 const values=sectionsOf(frame,w,h,left)
 const out=values.filter(a=>a.x2>=0&&a.x1<=w&&Math.min(a.y1,a.y2)<h-2&&Math.max(a.y1,a.y2)>2)
 const q=frame.vp
 ctx.save()
 ctx.setTransform(ctx.canvas.width/w,0,0,ctx.canvas.height/h,0,0)
 if(!print)ctx.clearRect(0,0,w,h)
 const reset=()=>ctx.restore()
 if(!out.length&&!frame.rig){reset();return}
 const paper='#f5f7fb',accent='#ffa072',ink='rgba(5,12,17,.72)',faint='#d1e1ef9c'
 function line(x,y,end,to,color,alpha=1,r=.92,dash=0){
   ctx.globalAlpha=alpha;ctx.lineWidth=r*z;ctx.strokeStyle=color
   if(dash)ctx.setLineDash([dash*z,3*z])
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(end,to);ctx.stroke()
   if(dash)ctx.setLineDash([])
 }
 function label(x,y,value,size,color,align='left',strong=false){
   ctx.font=(strong?'600 ':'500 ')+(size*z)+'px Consolas, "SFMono-Regular", monospace'
   ctx.textAlign=align;ctx.textBaseline='middle';ctx.globalAlpha=1
   ctx.shadowColor='#000';ctx.shadowBlur=3*z*ctx.canvas.width/w
   ctx.fillStyle=color;ctx.fillText(value,x,y)
   ctx.shadowBlur=0
 }
 // Display the actual joint centres, including left/right depth, even
 // when a limb passes behind the torso. Values are heights above the deck.
 if(frame.rig){
   const project=(b,u,v,d)=>{
     const a=frame.rig,k=b*16
     const p=[0,1,2].map(i=>a[k+i]*u+a[k+4+i]*v+a[k+8+i]*d+a[k+12+i])
     const clip=i=>p[0]*q[i]+p[1]*q[4+i]+p[2]*q[8+i]+q[12+i]
     const f=clip(3)
     return {x:w*.5*(1+clip(0)/f),y:h*.5*(1-clip(1)/f),z:f,height:p[1]}
   }
   const joints=[-1,1].map((s,j)=>{
     const arm=j===1?25:3
     return [project(2,3.01*s,160.91,7.76),project(arm,13.72*s,138.87,-.4),
       project(arm,18.16*s,110.93,.66),project(arm+1,23*s,86.42,2.6),
       project(50+j,8*s,95.26,-1.1),project(52+j,9.71*s,52.77,.6),
       project(61+j,12.5*s,11-frame.shankRise,0)]
   })
   const valid=p=>p.z>1&&Number.isFinite(p.x+p.y)
   const score=a=>a.reduce((n,v)=>n+v.z,0)
   const near=Math.abs(score(joints[0])-score(joints[1]))>13
     ? +(score(joints[0])>score(joints[1])) : +((joints[0][4].x<joints[1][4].x)!==left)
   const jointLink=(a,b,tint,alpha,dashes=0)=>{
     if(!valid(a)||!valid(b))return
     line(a.x,a.y,b.x,b.y,ink,alpha,.99+1.52,dashes)
     line(a.x,a.y,b.x,b.y,tint,alpha,1.05,dashes)
   }
   for(const i of [0,1,4])jointLink(joints[0][i],joints[1][i],paper,.52,4)
   for(const j of [1-near,near]){
     const set=joints[j],color=j===near?'#ffd398':'#91eddc',alpha=j===near?.98:.76
     for(const [i,k] of [[1,2],[2,3],[4,5],[5,6]])jointLink(set[i],set[k],color,alpha)
     for(const p of set){
       if(!valid(p))continue
       ctx.beginPath();ctx.arc(p.x,p.y,3.32*z,0,Math.PI*2);ctx.globalAlpha=alpha
       ctx.fillStyle='#152024';ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=1.61*z;ctx.stroke()
     }
   }
   if(frame.mode!==4){
     const zone=left?min(w*.21,w*.5-.143*h):max(w*.76,w*.5+.143*h)
     const names=['Eye','Shoulder','Elbow','Wrist','Hip','Knee','Ankle']
     const markers=joints[near].map((p,i)=>({...p,name:names[i]}))
       .filter(p=>valid(p)&&p.y>=top-6&&p.y<=bottom+6&&p.x>=0&&p.x<=w).sort((a,b)=>a.y-b.y)
     const bw=narrow?56:122,gap=min(rowHeight,(bottom-top)/max(markers.length,1))
     const start=left?max(pad+6*z,zone-bw*z):min(w-(bw+(print?14:79))*z,max(zone,w*.5+125*z))
     let y=top+gap*.5
     for(const p of markers){p.h=max(y,p.y);y=p.h+gap}
     y=bottom-gap*.5
     for(const p of markers.slice().reverse()){p.h=min(p.h,y);y=p.h-gap}
     if(markers.length>4&&markers[0].h>top+31*z&&!narrow)label(start,markers[0].h-26*z,'JOINT HEIGHT',10.5,faint,'left',true)
     for(const p of markers){
       const dir=left?-1:1,to=left?start+(bw+5)*z:start-8*z,x0=p.x+6*z*dir
       if((to-x0)*dir>0){
         line(x0,p.y,to,p.h,ink,.55,1.8)
         line(x0,p.y,to,p.h,'#ffe4bf',.78,.81,4)
       }
       const val=p.height.toFixed(1)+' cm'
       if(abs(to-p.x)<44*z||narrow){
         ctx.fillStyle=ink;ctx.globalAlpha=.92;ctx.beginPath()
         ctx.roundRect(start-5*z,p.h-gap*.46,(bw+9)*z,gap*.92,4*z);ctx.fill()
       }
       if(narrow){
          label(start,p.h-6.5*z,p.name.toUpperCase(),9.2,accent,'left',true)
          label(start,p.h+6*z,val,10.3,paper)
       }else{
          label(start,p.h,p.name,12.7,paper)
          label(start+(bw-4)*z,p.h,val,12.7,'#ffd398','right',true)
       }
     }
   }
   reset();return
 }
 // A scale at the depth of the stage origin for standing studies.
 // It is deliberately absent in free fall and when looking from above.
 const ground=y=>.5*h*(1-(q[5]*y+q[13])/(q[7]*y+q[15]))
 const ruler=w*.5-h*.202
 if(wide&&frame.mode===7&&abs(q[7])<.3&&(print||ruler>Math.min(w*.04+247,w*.4))&&ground(180)<ground(0)){
   let lo=max(top,ground(180)),hi=min(bottom,ground(0))
   if(hi>lo)line(ruler,lo,ruler,hi,faint,.84,.7)
   for(let y=0;y<=180;y+=5){
     const t=ground(y),size=y%20===0?9:y%10===0?6:3
     if(t<lo||t>hi)continue
     line(ruler-size*z,t,ruler,t,paper,.75,.87)
     if(size>7)label(ruler-15*z,t,y+'',10.4,'#cad4df','right')
   }
   if(lo>top+16)label(ruler-2*z,lo-12*z,'CM',10,faint,'right',true)
 }
 // Pack labels separately from the actual brackets. In a knee bend the
 // stations can change order or even pass directly above one another.
 const field=narrow?56*z:124*z
 let x=left?max(print?pad:14*z,w*.5-.183*h-field):min(w-(print?pad:Math.max(.04*w+61,77))-field,w*.5+.193*h)
 // Keep the leaders out of the silhouette in a close crouch.
 const extent=left?min(...out.map(a=>a.x1)):max(...out.map(a=>a.x2))
 if(left)x=max(print?pad:14*z,min(x,extent-29*z-field))
 else x=min(w-(print?pad:Math.max(.04*w+61,77))-field,max(x,extent+36*z))
 const sorted=out.map(a=>({...a,target:left?a.y1:a.y2})).sort((a,b)=>a.target-b.target)
 const gap=min(rowHeight,(bottom-top)/sorted.length)
 const margin=gap*.48
 let next=top+margin
 for(let a of sorted){a.cy=max(next,a.target);next=a.cy+gap}
 next=bottom-margin
 for(let a of sorted.slice().reverse()){a.cy=min(next,a.cy);next=a.cy-gap}
 const first=sorted[0].cy
 if(!narrow&&first>top+38*z&&sorted.length>=5){
   label(x,first-29*z,'SUIT SPAN',10.5,'#ced9df','left',true)
   line(x,first-18*z,x+field-4*z,first-18*z,faint,.65,.88)
 }
 for(let {key,x1,y1,x2,y2,name,span,cy} of sorted){
   const gold=key===1||key===2,color=gold?accent:paper
   const sign=left?-1:1,end=left?x1:x2,y=left?y1:y2
   const edge=left?x+field+2*z:x-9*z
   const dist=(edge-end)*sign
   const corner=dist>14*z?edge-sign*min(18*z,.49*dist):end
   const tick=gold?4.3*z:3.8*z
   const length=Math.hypot(x2-x1,y2-y1)
   if(length>1.6*z){
     line(x1,y1,x2,y2,ink,.74,1.7,4)
     line(x1,y1,x2,y2,color,gold?.97:.78,1,4)
     for(const [u,v] of [[x1,y1],[x2,y2]]){
       const tx=tick*(y1-y2)/length,ty=tick*(x2-x1)/length
       line(u-tx,v-ty,u+tx,v+ty,ink,.84,2.8)
       line(u-tx,v-ty,u+tx,v+ty,color,1,1.45)
     }
   }
   if(dist>6*z){
     line(end+3*z*sign,y,corner,y,ink,.7,1.8)
     line(corner,y,edge,cy,ink,.7,1.8)
     line(end+3*z*sign,y,corner,y,color,.72,.84)
     line(corner,y,edge,cy,color,.72,.84)
   }
   if(dist<10*z){
     ctx.fillStyle=ink;ctx.globalAlpha=.92;ctx.beginPath()
     ctx.roundRect(x-5*z,cy-gap*.46,field+8*z,gap*.92,4*z);ctx.fill()
   }
   if(narrow){
     label(x,cy-6*z,name.toUpperCase(),9.5,color,'left',true)
     label(x,cy+6*z,span.toFixed(1)+' cm',10.7,paper)
   }else{
     label(x,cy,name,12.8,paper)
     label(x+field-4*z,cy,span.toFixed(1)+' cm',12.8,color,'right',true)
   }
 }
 reset()
}
