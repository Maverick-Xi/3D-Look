// Local transfer format. Only static triangles stored in the GLB itself are read.
// We do not instantiate loaders, material scripts, textures, data URIs or external resources.
import {Matrix4} from 'three/src/math/Matrix4.js'
import {Quaternion} from 'three/src/math/Quaternion.js'
import {Vector3} from 'three/src/math/Vector3.js'
import {clean,linearToSrgb} from './formats.js'
const magic=0x46546c67, jsonType=0x4e4f534a, binType=0x004e4942
const fail=()=>{throw new Error('GLB 格式不完整，仅支持内嵌静态三角网格的 GLB 2.0。')}
export function readGlb(bytes){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
  const word=i=>v.getUint32(i,true)
  if(bytes.length<36||word(0)!==magic||word(4)!==2||word(8)!==bytes.length||word(16)!==jsonType)fail()
  const n=word(12), bin=20+n+8
  if(bin>bytes.length||n>32*1024*1024||word(bin-4)!==binType||word(bin-8)+bin>bytes.length)fail()
  const data=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+n)))
  if(data.buffers?.[0]?.uri||data.buffers?.length!==1||!Array.isArray(data.nodes))fail()
  if(data.extensionsRequired?.some(k=>!['KHR_materials_unlit','KHR_materials_specular','KHR_materials_ior'].includes(k)))
    throw Error('此 GLB 使用了不支持的压缩或扩展。请导出不带压缩的 GLB。')
  const cache=new Map(), meshes=[]
  let count=0, tris=0, allocated=0, ignored=0
  function attr(id,type){
    const key=type+'_'+id
    if(cache.has(key))return cache.get(key)
    const a=data.accessors?.[id], b=data.bufferViews?.[a?.bufferView]
    if(!a||!b||b.buffer!==0||a.sparse||b.extensions?.EXT_meshopt_compression)fail()
    const cols={VEC3:3,VEC4:4,SCALAR:1}[a.type]
    const code=a.componentType
    const isIndex=type==='index', isColor=type==='colors'
    const width=code===5121?1:code===5123?2:code===5126||code===5125?4:0
    const stride=b.byteStride??width*cols, start=(a.byteOffset??0)+(b.byteOffset??0)
    const len=a.count
    if(!width||!cols||!Number.isSafeInteger(len)||len<1||len>17000000||!Number.isSafeInteger(stride)||stride<cols*width||
        !Number.isSafeInteger(start)||start<0||start+(len-1)*stride+width*cols>word(bin-8)||
        (a.byteOffset??0)+(len-1)*stride+width*cols>b.byteLength)fail()
    if(isIndex?(cols!==1||code===5126):isColor?cols<3:(cols!==3||code!==5126))fail()
    allocated+=len*(isIndex?4:12)
    if(allocated>460*1048576) throw Error('GLB 网格过大，无法轻量预览。')
    const arr=isIndex?(width>2?new Uint32Array(len):new Uint16Array(len)):isColor?new Uint16Array(3*len):new Float32Array(3*len)
    let p=0
    for(let i=0;i<len;i++)for(let j=0;j<(isIndex?1:3);j++){
      const off=bin+start+i*stride+j*width
      const num=code===5126?v.getFloat32(off,true):width===4?word(off):width===2?v.getUint16(off,true):v.getUint8(off)
      arr[p++]=isColor?Math.round(65535*Math.min(1,Math.max(0,num/(width===1?255:width===2?65535:1)))):num
    }
    cache.set(key,arr)
    return arr
  }
  const visit=(i,parent,path,depth)=>{
    const node=data.nodes[i]
    if(!node||depth>80||++count>40000)fail()
    const local=new Matrix4()
    if(node.matrix!=null)local.fromArray(node.matrix)
    else local.compose(new Vector3().fromArray(node.translation??[0,0,0]),new Quaternion().fromArray(node.rotation??[0,0,0,1]),new Vector3().fromArray(node.scale??[1,1,1]))
    const world=local.premultiply(parent)
    if(node.mesh!=null){
      const mesh=data.meshes?.[node.mesh]
      if(!Array.isArray(mesh?.primitives))fail()
      for(const prim of mesh.primitives) {
        if(prim.mode!=null&&prim.mode!==4){ignored++;continue}
        if(prim.extensions?.KHR_draco_mesh_compression||node.skin!=null)fail()
        const a=prim.attributes, mat=data.materials?.[prim.material]
        const base=mat?.pbrMetallicRoughness?.baseColorFactor||[1,1,1,1]
        const position=attr(a.POSITION,'position')
        const normal=a.NORMAL!=null?attr(a.NORMAL,'normal'):null
        const colors=a.COLOR_0!=null?attr(a.COLOR_0,'colors'):null
        const index=prim.indices!=null?attr(prim.indices,'index'):null
        tris+=index?index.length/3:position.length/9
        if(tris>25000000||meshes.length>24000)fail()
        const label=clean(node.name||mesh.name)
        meshes.push({name:label||'网格 '+(meshes.length+1),generated:!label,path,matrix:world.toArray(),
          position,normal,colors,index,rgb:base.slice(0,3).map(linearToSrgb),alpha:mat?.alphaMode==='BLEND'?base[3]:1})
      }
    }
    const p=node.name?[...path,clean(node.name)]:path
    for(const child of node.children||[])visit(child,world,p,depth+1)
  }
  const roots=data.scenes?.[data.scene??0]?.nodes
  if(!Array.isArray(roots))fail()
  const toMm=new Matrix4().makeScale(1000,1000,1000)
  for(const root of roots)visit(root,toMm,[],0)
  return {format:'GLB',meshes,note:(ignored?'未显示线和点。':'')+(data.textures?.length?'仅显示材质底色，不含贴图。':'')}
}

// Export visible occurrences with shared immutable buffers. The root converts mm to metres.
export function writeGlb(items){
  const g={asset:{version:'2.0',generator:'3D Look'},scene:0,scenes:[{nodes:[0]}],
    nodes:[{scale:[.001,.001,.001],children:[]}],meshes:[],materials:[],bufferViews:[],accessors:[],buffers:[]}
  let length=0
  const chunks=[], ids=new Map(), groups=new Map(), colorIds=new Map()
  function append(array,kind,box){
    if(ids.has(array))return ids.get(array)
    const index=kind==='SCALAR'
    const view={buffer:0,byteOffset:length,byteLength:array.byteLength,target:index?34963:34962}
    const a={bufferView:g.bufferViews.length,type:kind,count:array.length/(index?1:3),
      componentType:array instanceof Float32Array?5126:array instanceof Uint32Array?5125:array instanceof Uint16Array?5123:5121}
    if(!index&&a.componentType===5121)a.normalized=true
    if(box){a.min=box.min.toArray();a.max=box.max.toArray()}
    g.bufferViews.push(view)
    const id=g.accessors.push(a)-1
    ids.set(array,id)
    const pad=(4-array.byteLength%4)%4
    chunks.push(array,new Uint8Array(pad))
    length+=array.byteLength+pad
    return id
  }
  for(const item of items){
    const m=item.mesh
    if(!m.visible)continue
    const geo=m.geometry, a=geo.attributes, matrix=m.matrix.clone()
    // Viewport centring lives on the parent and never changes document coordinates.
    const attrs={POSITION:append(a.position.array,'VEC3',geo.boundingBox)}
    if(a.normal)attrs.NORMAL=append(a.normal.array,'VEC3')
    if(a.color&&!item.useBase) {
      // Four-byte aligned vertex strides are required by glTF.
      const source=a.color.array
      if(!colorIds.has(source)){
        const scale=a.color.normalized?(source instanceof Uint16Array?65535:255):1
        const colors=Float32Array.from(source,n=>n/scale)
        colorIds.set(source,append(colors,'VEC3'))
      }
      attrs.COLOR_0=colorIds.get(source)
    }
    const alpha=item.alpha??1
    const mat={name:item.name,doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[...(item.useBase?item.partBase:item.color).toArray(),alpha],metallicFactor:.28,roughnessFactor:.4}}
    if(alpha<1)mat.alphaMode='BLEND'
    const primitive={attributes:attrs,mode:4,material:g.materials.push(mat)-1}
    if(geo.index)primitive.indices=append(geo.index.array,'SCALAR')
    const mesh=g.meshes.push({name:item.name,primitives:[primitive]})-1
    let parent=0
    for(const name of item.path){
      const k=parent+'#'+name
      if(!groups.has(k)){
        const child=g.nodes.push({name,children:[]})-1
        g.nodes[parent].children.push(child)
        groups.set(k,child)
      }
      parent=groups.get(k)
    }
    g.nodes[parent].children.push(g.nodes.push({name:item.name,mesh,matrix:matrix.toArray()})-1)
  }
  if(!length)throw Error('请至少显示一个零件。')
  g.buffers.push({byteLength:length})
  const bytes=new TextEncoder().encode(JSON.stringify(g))
  const padding=new Uint8Array((4-bytes.length%4)%4).fill(32)
  const jsonSize=bytes.length+padding.length
  return new Blob([new Uint32Array([magic,2,28+jsonSize+length,jsonSize,jsonType]),bytes,padding,new Uint32Array([length,binType]),...chunks],{type:'model/gltf-binary'})
}
