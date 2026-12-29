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
export function table(empty=false){
  const tag=words(4,8,2,0)
  const lengths=empty?tag:words(4,8,2,1,4)
  const start=words(12,100,2,empty?0:4)
  const v=empty?Buffer.alloc(0):floats(0,0,0,.01,0,0,0,.02,0,.01,.02,0)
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
export function assembly(cached=true){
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
  const data=Buffer.concat([words(0,31,0,2),table(true),table()])
  return container(tree,['FaceTessellations/Directory',directory()],['FaceTessellations/block-a',data])
}
export const drawing=()=>{
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
  return container(['Images/Sheet_1',png],['Images/Sheet_0',png],['PreviewPNG',png])
}
