// Minimal synthetic SolidWorks display streams. No customer or tutorial CAD is shipped.
import {deflateRawSync} from 'node:zlib'
import {crc32} from '../src/vendor/solidworks.js'

const words=(...args)=>{
  const b=Buffer.alloc(args.length*4)
  args.forEach((n,i)=>b.writeUInt32LE(n,i*4))
  return b
}
function floats(...args){
  const b=Buffer.alloc(args.length*4)
  args.forEach((n,i)=>b.writeFloatLE(n,i*4))
  return b
}
export function block(name,data){
  const head=Buffer.from([20,0,6,0,8,0])
  const label=Buffer.from(Array.from(Buffer.from(name),x=>(x<<4)|(x>>4)))
  const raw=deflateRawSync(data)
  return Buffer.concat([head,words(0,crc32(data),raw.length,data.length,label.length),label,raw])
}
function container(...pairs){
  return Buffer.concat([Buffer.alloc(8),...pairs.map(([name,data])=>block(name,data))])
}
export function table(empty=false,x=0){
  const tag=words(4,8,2,0)
  const lengths=empty?tag:words(4,8,2,1,4)
  const start=words(12,100,2,empty?0:4)
  const v=empty?Buffer.alloc(0):floats(x,0,0,x+.01,0,0,x,.02,0,x+.01,.02,0)
  const n=empty?Buffer.alloc(0):floats(0,0,1,0,0,1,0,0,1,0,0,1)
  return Buffer.concat([lengths,start,v,start,n,tag,tag,words(1,8,2,0)])
}
export const part=()=>container(['Contents/DisplayLists',table()])
const u16=s=>Buffer.concat([Buffer.from([255,254,255,s.length]),Buffer.from(s,'utf16le')])
function directory(){
  const record=(name,a,id,chunk,index)=>Buffer.concat([
    u16(name),words(0,0,0,a,0,id,0),u16(chunk),words(index)])
  return Buffer.concat([words(2,16,2),record('plate-1@pack',0,31,'block-a',0),record('plate-2@pack',31,32,'',4294967295)])
}
export function assembly(cached=true,tables=[table(true),table()]){
  const ref=(n,x)=>`<swReference swName="plate" swReferenceNumber="${n}" swModelRef="1"
    swTransform="1 0 0 0 0 1 0 0 0 0 1 0 ${x} 0 0 1"/>`
  const xml=Buffer.from(`<?xml version="1.0"?><swSolidWorks>
    <swHeader><swFile id="2" swDocType="PART" swPath="C:\\not-a-path-to-read\\plate.SLDPRT"/></swHeader>
    <swModelList><swModel id="1" swFileRef="2" swName="plate"/>
      <swModel id="0" swName="pack">${ref(1,0)}${ref(2,.03)}
        <swReference swName="unused" swSuppressed="YES" swModelRef="99"/></swModel>
    </swModelList><swConfigurationList>
      <swConfiguration swModelRef="0" swMostRecentConfiguration="YES" swName="主配置"/>
    </swConfigurationList></swSolidWorks>`)
  const tree=['swXmlContents/COMPINSTANCETREE',xml]
  if(!cached)return container(tree)
  const data=Buffer.concat([words(0,31,0,tables.length),...tables])
  return container(tree,['FaceTessellations/Directory',directory()],['FaceTessellations/block-a',data])
}
export const drawing=()=>{
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
  return container(['Images/Sheet_1',png],['Images/Sheet_0',png],['PreviewPNG',png])
}

// Minimal MFC object records for saved part and assembly display colours.
// A number is an object reference. An array is a new COLORREF.
const short=n=>Buffer.from([n&255,n>>8])
const cls=name=>Buffer.concat([short(65535),short(1),short(name.length),Buffer.from(name)])
const paint=rgb=>Buffer.concat([Buffer.from([...rgb,rgb[3]??0].slice(0,4)),Buffer.alloc(8),u16(''),u16('')])
const style=c=>Array.isArray(c)?Buffer.concat([short(0x8033),paint(c)]):short(c||0)
const state=rgb=>Buffer.concat([words(1,0xffffffff),style(rgb)])
const body=n=>Buffer.concat([cls('uoTempBodyTessData_c'),short(n),cls('uoTempFaceTessData_c')])
const surface=i=>u16((i%2?'moSurfaceIdRep_c,':'moSimpleSurfIdRep_c,')+i+',1,')
const bodyPaint=(base,tint)=>Buffer.concat([Buffer.alloc(20),words(1,0xffffffff),cls('uoBodyPropInfo_c'),
  style(tint),Buffer.alloc(20),u16('Body'),words(0),state(base)])

export function coloredPart({base=[18,59,210],faces=[[220,10,8],57,null],empty=-1,tint=null,invalid=-1}={}){
  const data=[cls('moVisualProperties_c'),paint(base),short(1),body(faces.length)]
  for(const [i,c] of faces.entries()){
    if(i)data.push(Buffer.alloc(8),short(0x8037))
    const edges=Buffer.alloc(26)
    if(i===invalid)edges.writeUInt32LE(0xffffffff,2)
    data.push(Buffer.alloc(40),table(i===empty,i*.012),surface(i),edges,state(c),Buffer.alloc(20),surface(i))
  }
  if(tint)data.push(bodyPaint(null,tint))
  return container(['Contents/DisplayLists',Buffer.concat(data)])
}
export function coloredAssembly({first=null,second=[32,80,230],base=[220,30,10],faces=[null,null],
  tables,alias='plate-2@pack',truncate=0,tint=null,seed=null}={}){
  const occurrence=(name,c,rotate)=>Buffer.concat([u16(name),Buffer.from([+rotate]),Buffer.alloc(113+(rotate?72:0)),style(c)])
  const data=[cls('uoTempAssemblySHDData_c'),occurrence('plate-1@pack',first,false)]
  if(seed)data.push(short(0),u16(seed),Buffer.alloc(16))
  data.push(body(faces.length))
  for(const [i,c] of faces.entries()){
    if(i)data.push(Buffer.alloc(8),short(0x8037))
    data.push(state(c),Buffer.alloc(20),surface(i))
  }
  data.push(bodyPaint(base,tint),short(0x8030),occurrence(alias,second,true))
  const stream=Buffer.concat(data)
  return Buffer.concat([assembly(true,tables),block('Contents/DisplayLists',stream.subarray(0,stream.length-truncate))])
}
