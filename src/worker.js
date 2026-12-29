import {gunzipSync} from 'fflate'
import {decodeModel} from './importers.js'
import {CAD,ext} from './formats.js'

// Spawn one short-lived worker per request. Closing it frees the WASM heap
// even if the underlying CAD reader cannot yield during a long transfer.
self.onmessage=async({data:{file,files,wasm,quality}})=>{
  const progress=text=>self.postMessage({progress:text})
  try{
    const isCAD=CAD.includes(ext(file.name))
    const init=async()=>{
      if(!isCAD)return null
      progress('正在启动本地 CAD 内核')
      let packed
      if(wasm)packed=Uint8Array.fromBase64?Uint8Array.fromBase64(wasm):Uint8Array.from(atob(wasm),c=>c.charCodeAt(0))
      else{
        // The Windows bundle serves its own resources from memory.
        const res=await fetch('https://3d-look.invalid/occt.wasm.gz',{cache:'no-store'})
        if(!res.ok)throw Error('无法加载内置 CAD 内核。')
        packed=new Uint8Array(await res.arrayBuffer())
      }
      return self.occtimportjs({wasmBinary:gunzipSync(packed),print:()=>{},printErr:()=>{}})
    }
    const read=async source=>{
      if(source instanceof Blob)return source.arrayBuffer()
      if(!/^https:\/\/3d-look\.invalid\/data\/[0-9]+\/[0-9]+$/.test(source.url))throw Error('无效的本地文件标识。')
      const response=await fetch(source.url,{cache:'no-store'})
      if(!response.ok)throw Error('无法读取所选文件，可能已移动或被锁定。')
      return response.arrayBuffer()
    }
    const [kernel,buffer]=await Promise.all([init(),read(file)])
    if(buffer.byteLength!==file.size)throw Error('文件在读取时发生变化，请重新打开。')
    const refs=new Map()
    let siblingBytes=0
    for(const f of files){
      const key=f.name.toLowerCase()
      if(ext(key)==='sldprt')refs.set(key,refs.has(key)?null:f)
    }
    const resolve=async name=>{
      const f=refs.get(name.toLowerCase())
      if(!f || f.size>160*1048576 || (siblingBytes+=f.size)>480*1048576)return null
      return read(f)
    }
    progress(isCAD?'正在读取曲面并生成网格':'正在解析模型')
    const doc=await decodeModel(new Uint8Array(buffer),file.name,{kernel,quality,resolve})
    const transfer=new Set()
    for(const m of doc.meshes)for(const a of [m.position,m.normal,m.index,m.colors])if(a)transfer.add(a.buffer)
    for(const a of doc.sheets||[])transfer.add(a.buffer)
    self.postMessage({doc},[...transfer])
  }catch(e){
    const msg=String(e?.message||'')
    const error=/[\u4e00-\u9fff]/.test(msg)?msg.slice(0,230):'解析失败。文件可能损坏、过大，或使用了尚未支持的编码。'
    self.postMessage({error})
  }
}

