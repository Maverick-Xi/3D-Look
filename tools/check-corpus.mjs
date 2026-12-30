// Read-only integration check against a locally installed tutorial corpus.
// Reports aggregate counts only. No files, file names or metadata leave the PC.
import {readdirSync,readFileSync,existsSync} from 'node:fs'
import {basename,extname,join,dirname} from 'node:path'
import {decodeModel} from '../src/importers.js'
const root=process.argv[2]
if(!root)throw Error('Pass an absolute directory containing SolidWorks test documents.')
const files=readdirSync(root,{recursive:true}).filter(s=>/\.sld(?:asm|prt|drw)$/i.test(s))
const grouped={}
for(const file of files){
  const kind=extname(file).toLowerCase().slice(1)
  const g=grouped[kind]??={total:0,mesh:0,preview:0,failed:0,partial:0,ref:0,instances:0,colorParts:0,faceColors:0,maxTriangles:0,maxObjects:0,times:[]}
  const full=join(root,file)
  const start=performance.now()
  g.total++
  try{
    const resolve=async name=>{
      if(process.argv.includes('--single')||!name||basename(name)!==name||!/\.sldprt$/i.test(name))return null
      const target=join(dirname(full),name)
      return existsSync(target)?readFileSync(target):null
    }
    const doc=await decodeModel(readFileSync(full),basename(file),{resolve})
    if(doc.meshes.length){
      g.mesh++
      g.instances+=doc.meshes.length
      g.colorParts+=doc.colorParts??0
      if(doc.meshes.some(m=>m.colors))g.faceColors++
      if(doc.missing?.length)g.partial++
      if(doc.fromSibling)g.ref++
      g.maxTriangles=Math.max(g.maxTriangles,doc.triangles)
      g.maxObjects=Math.max(g.maxObjects,doc.meshes.length)
    }else if(doc.sheets.length)g.preview++
    else g.failed++
    g.times.push(performance.now()-start)
  }catch(e){
    g.failed++
    if(process.argv.includes('--verbose'))console.error(basename(file),e.message)
  }
}
for(const g of Object.values(grouped)){
  const t=g.times.sort((a,b)=>a-b)
  g.medianMs=+(t[Math.floor(.50*t.length)]||0).toFixed(2)
  g.p95Ms=+(t[Math.floor(.95*t.length)]||0).toFixed(2)
  delete g.times
}
console.log(JSON.stringify(grouped,null,2))
if(Object.values(grouped).some(g=>g.failed))process.exitCode=1
