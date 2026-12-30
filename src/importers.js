import { parse as parseSW } from './vendor/solidworks.js'
import {readGlb} from './glb.js'
import {CAD,SW,clean,ext,titleOf,normalColor,srgbToLinear,linearToSrgb} from './formats.js'

function readStl(bytes,name){
  let position
  if(bytes.length>=84){
    const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
    const count=dv.getUint32(80,true)
    if(count>0 && 84+count*50<=bytes.length && bytes.length-84-count*50<=512){
      if(count>5500000)throw Error('STL 三角面超过上限。请降低导出精度。')
      position=new Float32Array(count*9)
      for(let i=0,j=0;i<count;i++){
        const base=96+50*i
        for(let k=0;k<36;k+=4)position[j++]=dv.getFloat32(base+k,true)
      }
    }
  }
  if(!position){
    const text=new TextDecoder().decode(bytes)
    if(!/^\s*solid(?:\s|$)/i.test(text))throw Error('STL 数据长度与三角面数量不符。')
    const count=(text.match(/\bvertex\s+/gi)||[]).length
    if(!count || count%3||count>12000000)throw Error('STL 三角面数据不完整或过多。')
    position=new Float32Array(count*3)
    const line=/\bvertex\s+(\S+)\s+(\S+)\s+(\S+)/gi
    let p=0, m
    while((m=line.exec(text)))for(let j=1;j<4;j++)position[p++]=Number(m[j])
    if(p!==position.length)throw Error('STL 三角面数据不完整。')
  }
  return {format:'STL',meshes:[{name,position}],assumed:true}
}

function readObj(bytes,name){
  const text=new TextDecoder().decode(bytes), verts=[], meshes=[]
  let offset=0, group=name, pos=[]
  const flush=()=>{
    if(pos.length)meshes.push({name:clean(group),position:new Float32Array(pos)})
    pos=[]
  }
  let triangles=0
  while(offset<text.length){
    const at=text.indexOf('\n',offset)
    const line=text.slice(offset,at===-1?text.length:at).split('#',1)[0].trim()
    offset=at===-1?text.length:at+1
    if(/^v\s/.test(line)){
      const parts=line.split(/\s+/,4)
      verts.push(+parts[1],+parts[2],+parts[3])
    }else if(/^[og]\s/.test(line)){
      flush()
      group=line.slice(2).trim()||name
    }else if(/^f\s/.test(line)){
      const ids=line.split(/\s+/).slice(1).map(s=>{
        const id=Number(s.split('/',1)[0])
        const i=id<0?verts.length+id*3:id*3-3
        if(!Number.isInteger(id)||i<0||i>=verts.length)throw Error('OBJ 顶点引用无效。')
        return i
      })
      for(let i=1;i<ids.length-1;i++){
        if(++triangles>3000000)throw Error('OBJ 网格过大。请使用二进制 STL 或 GLB。')
        for(const j of [ids[0],ids[i],ids[i+1]])pos.push(verts[j],verts[j+1],verts[j+2])
      }
    }
  }
  flush()
  return {format:'OBJ',meshes,assumed:true,note:'显示网格，不读取外部贴图或材质文件。'}
}

function rgbOf(color){
  if(!color||color.length<3)return normalColor
  const rgb=Array.from(color.slice(0,3))
  return rgb.every(v=>Number.isFinite(v)&&v>=-1e-6&&v<=1.000001)?rgb.map(v=>Math.max(0,Math.min(1,v))):normalColor
}
function addFaceColors(m,faces,linearFaces=false,cache){
  if(!faces?.some(f=>f.color))return m
  // Rounding linear values to eight bits turns dark sRGB paints into black.
  // Share a normalised 16-bit attribute for identical part instances.
  const cached=cache?.get(faces)
  if(cached&&cached.position===m.position&&m.rgb.every((v,i)=>v===cached.base[i])){
    m.rgb=[1,1,1]
    m.colors=cached.colors
    return m
  }
  const colors=new Uint16Array(m.position.length)
  const linear=rgb=>rgbOf(rgb).map(v=>Math.round(srgbToLinear(v)*65535))
  const c=linear(m.rgb)
  for(let k=0;k<colors.length;k+=3){colors[k]=c[0];colors[k+1]=c[1];colors[k+2]=c[2]}
  for(const f of faces) {
    if(!f.color)continue
    const col=linearFaces?rgbOf(f.color).map(v=>Math.round(v*65535)):linear(f.color)
    const end=Math.min((f.last+1)*3,m.index?.length??m.position.length/3)
    for(let i=f.first*3;i<end;i++){
      const j=(m.index?m.index[i]:i)*3
      colors[j]=col[0];colors[j+1]=col[1];colors[j+2]=col[2]
    }
  }
  cache?.set(faces,{position:m.position,base:m.rgb,colors})
  m.rgb=[1,1,1]
  m.colors=colors
  return m
}

function cadDocument(o,kind,bytes,quality){
  const format=['stp','step','p21'].includes(kind)?'STEP':['igs','iges'].includes(kind)?'IGES':'BREP'
  const method={STEP:'ReadStepFile',IGES:'ReadIgesFile',BREP:'ReadBrepFile'}[format]
  if(format==='STEP'&&!/ISO-10303-21/i.test(new TextDecoder().decode(bytes.subarray(0,8192)))) {
    throw Error('未找到 STEP 文件头。请检查文件是否完整，压缩包请先解压。')
  }
  const q=quality==='fine'?1:quality==='fast'?-1:0
  const params={linearUnit:'millimeter',linearDeflectionType:'bounding_box_ratio',
    linearDeflection:q>0?.0002:q<0?.005:.00065,angularDeflection:q>0?.11:q<0?.65:.21}
  let result
  try { result=o[method](bytes,params) } catch {throw Error(format+' 解析失败。文件可能不完整、过大或包含不支持的几何。')}
  if(!result?.success||!result.meshes?.length)throw Error('未从 '+format+' 中读出曲面或实体。若为外部引用装配，请先导出为单个 STEP 文件。')
  const paths=new Map()
  function walk(node,path=[],level=0){
    if(!node||level>80)return
    const name=clean(node.name)
    for(const id of node.meshes||[])paths.set(id,{path,name})
    for(const child of node.children||[])walk(child,name?[...path,name]:path,level+1)
  }
  walk(result.root)
  const meshes=[]
  let triangles=0
  for(let i=0;i<result.meshes.length;i++){
    const src=result.meshes[i], a=src.attributes
    if(!a?.position?.array?.length||!src.index?.array?.length)continue
    triangles+=src.index.array.length/3
    if(triangles>7000000)throw Error('曲面细分后网格过大，请在设置里切换到快速模式。')
    const path=paths.get(i)
    const label=clean(src.name)||path?.name
    const name=label||'实体 '+(i+1)
    const position=Float32Array.from(a.position.array)
    const normal=a.normal?.array?.length===position.length?Float32Array.from(a.normal.array):null
    const index=position.length/3<65536?Uint16Array.from(src.index.array):Uint32Array.from(src.index.array)
    // OCCT Quantity_Color is linear; the common material adapter expects sRGB.
    const rgb=src.color?rgbOf(src.color).map(linearToSrgb):normalColor
    const m={name,generated:!label,path:path?.path,position,normal,index,rgb}
    meshes.push(addFaceColors(m,src.brep_faces,true))
    result.meshes[i]=null
  }
  return {format,meshes,quality}
}

function validate(doc){
  if(!doc.meshes.length){
    if(doc.sheets?.length)return doc
    if(doc.format==='SLDDRW')throw Error('工程图没有可用的内嵌图页。请用本机 eDrawings 打开。')
    if(doc.format==='SLDASM')throw Error('缺少可用的装配体显示网格。请同时选择装配文件和引用的零件，或另存为 STEP。')
    if(doc.format==='SLDPRT')throw Error('零件未保存显示网格。可用 eDrawings 打开，或在 SolidWorks 中另存为 STEP。')
    throw Error('文件内没有可供预览的三角网格。')
  }
  if(doc.meshes.length>25000)throw Error('零件数量过多，请打开轻量配置。')
  const seen=new Set()
  let triangles=0
  for(const m of doc.meshes){
    const p=m.position,k=m.index
    const count=k?k.length:p.length/3
    if(!count||p.length%3||count%3||!m.name)throw Error('模型包含不完整的网格。')
    if(!seen.has(p)){
      if(!p.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e13))throw Error('模型顶点坐标无效。')
      seen.add(p)
    }
    if(m.matrix&&(m.matrix.length!==16||!m.matrix.every(n=>Number.isFinite(n)&&Math.abs(n)<1e14)))throw Error('组件位置无效。')
    if(k&&!k.every(n=>n>=0&&n<p.length/3))throw Error('模型顶点索引超出范围。')
    if(m.normal&&(m.normal.length!==p.length||!m.normal.every(Number.isFinite)))m.normal=null
    if(m.colors&&m.colors.length!==p.length)m.colors=null
    m.rgb=rgbOf(m.rgb)
    m.alpha=Number.isFinite(m.alpha)?Math.min(1,Math.max(.08,m.alpha)):1
    m.path=(m.path||[]).map(clean).filter(Boolean).slice(0,60)
    triangles+=count/3
  }
  doc.triangles=triangles
  return doc
}

export async function decodeModel(bytes,name,{kernel,resolve,quality='balanced'}={}){
  const kind=ext(name)
  let doc
  if(SW.includes(kind)){
    const r=await parseSW(bytes,name,resolve)
    const cache=new WeakMap()
    const meshes=r.meshes.map(m=>addFaceColors({
      name:clean(m.name)||'零件',generated:!!m.generated||!clean(m.name),position:m.position,normal:m.normal,
      rgb:rgbOf(m.color),alpha:m.opacity,hidden:!!m.isHidden,matrix:m.matrix,
      partBase:m.partBase&&(m.brepFaces?.length||m.partBase.some((v,i)=>v!==m.color?.[i]))?rgbOf(m.partBase):null,
      path:m.assemblyPath?.split('/').slice(0,-1).map(s=>s.split('@')[0])
    },m.brepFaces,false,cache))
    doc={format:r.format,meshes,colorParts:r.meshes.filter(m=>m.hasOriginalColor).length,config:r.config,missing:r.missing,fromSibling:r.fromSibling,sheets:r.sheets}
  }else if(CAD.includes(kind)) doc=cadDocument(kernel,kind,bytes,quality)
  else if(kind==='stl')doc=readStl(bytes,titleOf(name))
  else if(kind==='obj')doc=readObj(bytes,titleOf(name))
  else if(kind==='glb')doc=readGlb(bytes)
  else throw Error('不支持此文件格式。')
  return validate(doc)
}

