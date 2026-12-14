// Encode the 96 body angles and the 53-angle portrait. Keep the page
// independent of WebGPU and of relative image paths on a phone.
const fs=require('node:fs')
const path=require('node:path')
const {execFile}=require('node:child_process')
const run=require('node:util').promisify(execFile)
const data=path.join(__dirname,'turn')
const input=path.join(__dirname,'..','proof')
const keys=Object.keys(require('./turn.cjs'))
async function pack(){
 fs.mkdirSync(data,{recursive:true})
 const jobs=keys.slice()
 async function worker(){
  while(jobs.length){
   const key=jobs.shift(),face=key.startsWith('TurnFace')
   const dst=path.join(data,key+'.webp'),src=path.join(input,key+'.jpg')
   if(process.argv.includes('--assemble'))continue
   if(fs.existsSync(dst)&&fs.statSync(dst).mtimeMs>fs.statSync(src).mtimeMs&&!process.argv.includes('--all'))continue
   await run('ffmpeg',['-nostdin','-loglevel','error','-threads','1','-filter_threads','1','-y','-i',src,
     '-vf','scale='+(face?'1872:1560':'816:1700')+':flags=lanczos','-frames:v','1','-c:v','libwebp',
     '-quality',face?'84':'89','-compression_level','5',dst])
  }
 }
 await Promise.all([worker(),worker(),worker(),worker()])
 const as64=f=>fs.readFileSync(f).toString('base64')
 const byteLength=keys.map(k=>fs.statSync(path.join(data,k+'.webp')).size).reduce((a,b)=>a+b)
 console.log(keys.length+' photographs, '+(byteLength/1e6).toFixed(2)+' MB of WebP')
 if(process.argv.includes('--images'))return
 const cut=f=>path.join(__dirname,'..','cut',f)
 const fonts=fontRules()
   .replace(/url\(([^)]+)\)/g,(_,f)=>'url(data:font/woff2;base64,'+as64(cut(f))+')')
 // Interleave primary angles so the first portrait and a usable overview
 // are ready before the fine increments finish downloading.
 const first=new Set(['TurnBody0','TurnFace19','TurnFace26',...Object.values(guide).filter(v=>Number.isInteger(v?.plate)).map(v=>'TurnBody'+v.plate)])
 const ranked=keys.map(k=>{
   const index=k.startsWith('TurnBody')?+k.substring(8):+k.substring(8)-26
   const n=Math.abs(index)
   const order=[24,12,6,3,1].findIndex(step=>n%step===0)
   return {key:k,order:first.has(k)?-1:order}
 }).sort((a,b)=>a.order-b.order)
 const records=ranked.map(({key:k})=>'<script>loadPlate("'+k.slice(4,5)+'",'+Number(k.slice(8))+',"'+as64(path.join(data,k+'.webp'))+'")</script>')
 const page=turnPage(records.join('\n'),fonts+'\n/*\n'+fs.readFileSync(cut('Barlow-OFL.txt'),'utf8')+'\n*/')
 fs.writeFileSync(path.join(__dirname,'Mira-Turn.html'),page)
}

const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8')
const guide=JSON.parse(read('landmarks.json'))
const fontRules=()=>read('../cut/style.css').match(/@font-face\{[^}]+\}/g).join('\n')
function turnPage(images,fonts=fontRules()){
 const source=read('../cut/index.html')
 return read('turn.html')
   .replace('__FONT__',()=>fonts)
   .replace('__BRAND__',()=>source.match(/<div class="brand">.*?<\/div>/)[0])
   .replace('__SIGN__',()=>source.match(/<svg class="signature"[\s\S]*?<\/svg>/)[0])
   .replace('__GUIDE__',()=>JSON.stringify(guide))
   .replace('__IMAGES__',()=>images)
}
module.exports={turnPage,keys}
if(require.main===module)pack().catch(e=>{console.error(e);process.exitCode=1})
