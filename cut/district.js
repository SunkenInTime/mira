// The two deterministic plates are drawn offline by build/flightline.html.
// Decode them alongside character construction. All parallax and changing
// light, visibility and lens filtering happen in world space in stage.wgsl.
export function fieldImages(){
 const decode=async request=>{
   const response=await request
   if(!response.ok)throw Error('Could not load the mountain flight line')
   return createImageBitmap(await response.blob(),{premultiplyAlpha:'premultiply',colorSpaceConversion:'none'})
 }
 return Promise.all([decode(fetch('valley.webp')),decode(fetch('apron.webp'))])
}
export function makeDistrict(device,images){
 const w=6144,h=768,levels=6,depth=2
 const usage=GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT
 const field=device.createTexture({label:'Hangar 08 · valley and apron',size:[w,h,depth],format:'rgba8unorm',usage,mipLevelCount:levels})
 const down=document.createElement('canvas')
 for(let layer=0;layer<depth;layer++){
   let image=images[layer]
   if(image.width!==w||image.height!==h)throw Error('Unexpected field plate dimensions')
   for(let k=0;k<levels;k++){
     device.queue.copyExternalImageToTexture({source:image},
       {texture:field,origin:[0,0,layer],mipLevel:k,premultipliedAlpha:true},[w>>k,h>>k])
     if(k+1<levels){
       // Each mip is a separate source. Resizing the current canvas
       // before copying it would discard its contents.
       const prev=image
       image=k%2===0?down:document.createElement('canvas')
       image.width=w>>(k+1);image.height=h>>(k+1)
       image.getContext('2d').drawImage(prev,0,0,image.width,image.height)
     }
   }
   images[layer].close()
 }
 down.width=down.height=1
 return [
   {binding:42,resource:field.createView({dimension:'2d-array'})},
   {binding:43,resource:device.createSampler({addressModeU:'repeat',magFilter:'linear',minFilter:'linear',mipmapFilter:'linear'})}
 ]
}
