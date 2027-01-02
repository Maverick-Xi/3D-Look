import {bindingClosures} from './csp.mjs'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {gzipSync} from 'node:zlib'
import {createRequire} from 'node:module'
import {build,transform} from 'esbuild'
import {makeDemo} from './demo.mjs'

process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const require=createRequire(import.meta.url)
const lucide=require('lucide')
const read=p=>fs.readFileSync(p,'utf8')
const write=(p,value)=>fs.writeFileSync('dist/'+p,value)
const compress=u8=>gzipSync(u8,{level:9}).toString('base64')
const safe=s=>s.replace(/<\/script/gi,'<\\/script')
const bundle=async p=>(await build({
  entryPoints:['src/'+p+'.js'],bundle:true,write:false,minify:true,legalComments:'none',
  target:['chrome104','safari16'],format:'iife',define:{'process.env.NODE_ENV':'"production"'}
})).outputFiles[0].text
fs.mkdirSync('dist',{recursive:true})
fs.mkdirSync('build',{recursive:true})
let html=read('src/index.html')
const dynamic='ArrowLeftRight Blend Box Boxes Camera Check ChevronDown ChevronRight ChevronsDownUp ChevronsUpDown CircleHelp Cuboid Download ExternalLink Eye EyeOff FileBox FileImage FolderOpen Heart Info Maximize Minimize Moon RefreshCw RotateCcw Settings2 Square Sun Triangle X'
const ids=new Set(dynamic.split(' '))
html=html.replace(/<i data-i="(.+?)"><\/i>/g,(_,i)=>{
  ids.add(i)
  return `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><use href="#ic-${i}"/></svg>`
})
const definitions=[...ids].map(key=>{
  if(!lucide[key])throw Error('Missing icon '+key)
  const children=lucide[key].map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')
  return '<symbol id="ic-'+key+'" viewBox="0 0 24 24">'+children+'</symbol>'
})
const sprite='<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="position:absolute;left:0;top:0;width:0;height:0;overflow:hidden"><defs>'+definitions.join('')+'</defs></svg>'
const icon='data:image/svg+xml;base64,'+fs.readFileSync('assets/logo.svg').toString('base64')
const bin=process.env.OCCT_DIST||'node_modules/occt-import-js/dist'
const licenses=[read('LICENSE'),fs.existsSync('THIRD_PARTY.md')?read('THIRD_PARTY.md'):'',...fs.readdirSync('licenses').sort().map(n=>n+'\n'+read('licenses/'+n))].join('\n\n')
const [app,worker,styles]=await Promise.all([bundle('main'),bundle('worker'),transform(read('src/theme.css'),{loader:'css',minify:true})])
const demo=Buffer.from(await makeDemo().arrayBuffer())
// A 3-vector of floats occupies 12 bytes. Delta coding each byte lane
// separately makes the built-in GLB compress well without precision loss.
const lanes=Buffer.allocUnsafe(demo.length)
let next=0
for(let i=0;i<12;i++)for(let j=i;j<demo.length;j+=12)lanes[next++]=demo[j]-(demo[j-12]||0)
const kernel=gzipSync(fs.readFileSync(bin+'/occt-import-js.wasm'),{level:9})
const resources={app:safe(app),worker:safe(worker),demo:compress(lanes),occt:safe(bindingClosures(read(bin+'/occt-import-js.js'))),
  wasm:kernel.toString('base64'),licenses:safe(licenses),sprite,icon,styles:styles.code}
function emit(connect){
  return html.replace(/\{\{(\w+)\}\}/g,(_,k)=>{
    if(k==='connect')return connect
    if(!(k in resources))throw Error('Missing '+k)
    return resources[k]
  })
}
write('3D-Look.html',emit("'none'"))
resources.wasm=''
fs.writeFileSync('build/occt.wasm.gz',kernel)
fs.writeFileSync('build/desktop.html',emit("'self'"))
fs.writeFileSync('build/demo.glb',demo)
console.log('3D-Look.html • '+(fs.statSync('dist/3D-Look.html').size/1048576).toFixed(2)+' MiB')

