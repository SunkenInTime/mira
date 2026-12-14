// Keep the stance and focal length fixed through the rotation.
// The guide bearings are stored with their traces in landmarks.json.
const build=(n=96,faces=26)=>{
 const shot=(i,face)=>{
   const angle=2*Math.PI*i/n
   return {mode:0,time:1.59,dist:503.75,fov:.384,angle,pitch:.001,at:[0,87.8,0],crop:true,light:angle-.711,film:0,exposure:1.028,size:[1008,2100],pose:{},print:true,quality:.992,samples:6,ultra:true,startAdapted:true,...(face?{
      at:[2.03,157.89,1.66],dist:108,pose:{smile:.20,squint:.065},fov:.61,gate:.286,light:angle-.778,pitch:.013,crop:false,loose:false,wind:0,gravity:1,aperture:.32,size:[2520,2100],exposure:.979
   }:{})}
 }
 const jobs={}
 for(let i=0;i<n;i++)jobs['Body'+i]=shot(i,false)
 for(let i=-faces;i<=faces;i++)jobs['Face'+(i+faces)]=shot(i,true)
 return jobs
}
module.exports=Object.fromEntries(Object.entries(build()).map(([key,info])=>['Turn'+key,info]))
