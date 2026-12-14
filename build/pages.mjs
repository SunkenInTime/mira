// Static WebGPU studio and a progressively loaded turntable for devices
// without WebGPU. Only named viewer assets enter the public directory.
import {copyFileSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {turnPage, keys} from './turntable.cjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const read=file=>readFileSync(root+file,'utf8')
const put=(name,bytes)=>writeFileSync(root+'dist/'+name,bytes)
const copy=(src,dest)=>copyFileSync(root+src,root+'dist/'+dest)
mkdirSync(root+'dist/angles',{recursive:true})

const modules=['console','cues','district','gesture-tracks','gestures','gpu','guides',
 'hair','motion','pilot','presence','pressure','sculpt','showcase','soma','stride-view','touch']
const assets=['style.css','stage.wgsl','mira.png','ready.webp','takes.webp','apron.webp',
 'valley.webp','Barlow-OFL.txt','barlow500.woff2','barlow600.woff2','barlowcondensed600i.woff2']
for(const file of [...modules.map(m=>m+'.js'),...assets])copy('cut/'+file,file)
for(const file of ['404.html','_headers','_redirects'])copy('build/site/'+file,file)

// Keep the live seven-shot reel. Only the offline studio has a companion movie.
const studio=read('cut/index.html')
 .replace(/<a id="(?:filmFallback|saveReel)"[^>]*>.*?<\/a>/g,'')
 .replace('href="Mira-Turn.html"','href="/turn.html"')
 .replace('</head>',`<meta name="description" content="Meet Mira Vale in a real-time WebGPU character studio. Orbit her, change the light, or take over any shot in the live reel.">
<meta name="theme-color" content="#10151b">
<meta property="og:title" content="Mira Vale · Orbital">
<meta property="og:type" content="website">
<meta property="og:description" content="An interactive character study in WebGPU. Watch the reel or take over the camera.">
<meta property="og:image" content="https://mira.daracloud.uk/ready.webp">
<meta property="og:image:alt" content="Mira in her teal flight suit, looking over one shoulder.">
<meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="ready.webp" as="image" fetchpriority="high">
<link rel="modulepreload" href="gpu.js">
<link rel="modulepreload" href="motion.js">
</head>`)
assert(!/\.mp4|saveReel|filmFallback/i.test(studio))
assert(studio.includes('id="watch"')&&studio.includes('href="/turn.html"'))
put('index.html',studio)

// The plates use the same camera and indexing as the standalone viewer.
// Only the current frame and its neighbours need to leave the server.
for(const key of keys)copy('build/turn/'+key+'.webp','angles/'+key+'.webp')
const register=keys.map(key=>{
 const [,type,i]=key.match(/^Turn(Body|Face)(\d+)$/)
 return "loadPlate('"+type[0]+"',"+i+")"
})
const turn=turnPage('').replaceAll('./Mira-Depth.html?', './?')
const script=turn.match(/<script>([\s\S]*?)<\/script>/)
assert(script)
put('turn.js',script[1]+'\n'+register.join('\n')+'\n')
put('turn.html',turn.replace(script[0],'<script src="turn.js"></script>'))
console.log('Built the studio, live reel and '+keys.length+' turntable angles in dist/')
