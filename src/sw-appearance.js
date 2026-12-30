// Appearance information saved alongside the SOLIDWORKS display meshes.
// Mesh data and display metadata use separate streams in an assembly. Only
// accept material records in their owning occurrence, body or face. In
// particular the first colour found in a display state is NOT a part colour.
const utf16=new TextDecoder('utf-16le')
const u16=(d,p)=>p>=0&&p+2<=d.length?d[p]+256*d[p+1]:-1
const u32=(d,p)=>p>=0&&p+4<=d.length?u16(d,p)+65536*u16(d,p+2):-1
const tag=t=>t>=0x8001&&t<0xffff
const occurrenceType='uoTempAssemblySHDData_c'
const faceType='uoTempFaceTessData_c'
const bodyType='uoTempBodyTessData_c'
const bodyStyle='uoBodyPropInfo_c'
const visual='moVisualProperties_c'

function named(d,p,name){
  if(p<6||u16(d,p-6)!==0xffff||u16(d,p-2)!==name.length||p+name.length>d.length)return false
  for(let i=0;i<name.length;i++)if(d[p+i]!==name.charCodeAt(i))return false
  return true
}
function marker(d,name,end){
  for(let p=6;p+name.length<=end;p++)if(d[p]===name.charCodeAt(0)&&named(d,p,name))return p+name.length
  return -1
}
function stringAt(d,start,limit){
  if(start<0||start+4>limit||d[start]!==255||d[start+1]!==254||d[start+2]!==255)return null
  let size=d[start+3],p=start+4
  if(size===255){size=u16(d,p);p+=2}
  if(size===65535){size=u32(d,p);p+=4}
  if(size<0||size>16384||p+2*size>limit)return null
  return {p,end:p+2*size}
}
function text(d,str){return utf16.decode(d.subarray(str.p,str.end))}
function colorAt(d,p,limit){
  // A real COLORREF is followed by a second colour and two MFC strings.
  // Preserve explicit black. A 0xffffffff sentinel means no assigned colour.
  if(p<0||p+20>limit||![0,1,4].includes(d[p+3]))return null
  const a=stringAt(d,p+12,limit)
  if(!a||!stringAt(d,a.end,limit))return null
  return [d[p]/255,d[p+1]/255,d[p+2]/255]
}
function isSurface(name){return name.includes('SurfIdRep_c,')||name.startsWith('moSurfaceIdRep_c,')}
function surface(d,i,end){
  const key=stringAt(d,i,end)
  if(!key||key.p+4>key.end||d[key.p]!==109||d[key.p+2]!==111)return null
  const name=text(d,key)
  if(!isSurface(name))return null
  return {start:i,end:key.end}
}
function surfaces(d,start,end){
  let first=null,last=null
  for(let i=start;i+4<=end;i++){
    if(d[i]!==255)continue
    const s=surface(d,i,end)
    if(!s)continue
    if(!first)first=s
    last=s
    i=s.end-1
    if(first!==last)break
  }
  return {first,last}
}

// An MFC archive numbers both class declarations and object instances. A
// repeated face material may be just a reference to an earlier object. Keep
// the counter local to the archive and stop resolving on an unknown layout.
class Palette{
  constructor(){
    this.records=new Map()
    this.next=0
    this.bodyClass=0
  }
  invalidate(){
    this.next=0
    this.records.clear()
  }
  take(){
    if(!this.next||this.next>=0x7fff)return 0
    return this.next++
  }
  read(d,at,limit){
    if(at<0||at+2>limit)return null
    const id=u16(d,at)
    if(!tag(id))return this.records.get(id)||null
    const color=colorAt(d,at+2,limit),obj=this.take()
    if(color&&obj)this.records.set(obj,color)
    return color
  }
}

function stateCount(d,p,end){
  const n=u32(d,p),key=u32(d,p+4)
  return n>0&&n<=256&&p+4+n*6<=end&&(key===0xffffffff||key<=0x7fffffff)?n:0
}
function faceColor(d,p,end,palette){
  const n=stateCount(d,p,end)
  if(!n)return null
  const color=palette.read(d,p+8,end)
  // Later display states have their own object IDs. Count declarations for
  // reference resolution, but never fill an uncoloured active state from them.
  if(n>1&&palette.next){
    let left=n-1
    for(let i=p+14;left&&i+22<=end;i++){
      if(!tag(u16(d,i))||d[i+14]!==255||!colorAt(d,i+2,end))continue
      palette.read(d,i,end)
      left--
      i+=21
    }
  }
  return color
}
function bodyColors(d,afterFace,end,palette){
  // Body properties follow the final surface key and its 20-byte trailer.
  // A part-level material table follows the last body's saved name.
  const pos=afterFace+20,n=stateCount(d,pos,end)
  if(!n)return {}
  let at=pos+4,body=null
  for(let k=0;k<n;k++){
    const id=u16(d,at+4)
    if(id===65535&&named(d,at+10,bodyStyle)){
      palette.bodyClass=palette.take()
      at+=10+bodyStyle.length
    }else if(tag(id)){
      if(palette.bodyClass&&id!==0x8000+palette.bodyClass)return {body}
      at+=6
    }else return {body}
    if(at+18>end)return {body}
    palette.take()
    const c=palette.read(d,at,end)
    if(!k)body=c
    if(tag(u16(d,at)))return {body} // Variable optical payload. Do not guess its length.
    at+=18
  }
  const name=stringAt(d,at+4,end)
  const base=name&&stateCount(d,name.end+4,end)?palette.read(d,name.end+12,end):null
  return {body,base}
}

export function partDisplayColors(d,tables){
  if(!tables.length)return null
  const start=tables[0].start
  const first=marker(d,faceType,start),body=marker(d,bodyType,start)
  if(first<0||first+40!==start||body<0||body+8+faceType.length!==first)return null
  const basePos=marker(d,visual,body)
  let base=colorAt(d,basePos,body)
  const palette=new Palette(), colors=new Array(tables.length)
  // The first face carries the class name. Subsequent faces use its ID.
  const next=tables[1]?.start-42
  const ref=u16(d,next)
  if(tag(ref))palette.next=(ref&0x7fff)+2
  let from=0,bodyEnd=u16(d,body)
  for(let i=0;i<tables.length;i++){
    const end=i+1<tables.length?tables[i+1].start-42:d.length
    const {first:a,last:b}=surfaces(d,tables[i].end,end)
    if(i)palette.take()
    if(!a||a===b){palette.invalidate();continue}
    // The first surface key precedes the per-edge records. The second
    // identifies the rendered face. Foreign layouts fall back to VisualStates.
    const edges=u32(d,a.end+2)
    const p=a.end+26+28*edges
    if(edges>=0&&p+10<=b.start)colors[i]=faceColor(d,p,b.start,palette)
    else palette.invalidate()
    if(i+1===bodyEnd){
      const inherited=bodyColors(d,b.end,end,palette)
      if(inherited.base)base=inherited.base
      if(inherited.body)for(let k=from;k<=i;k++)colors[k]??=inherited.body
      from=i+1
      if(from<tables.length){
        const n=u16(d,end-2)
        if(!tag(u16(d,end-4))||!n||from+n>tables.length){palette.invalidate();bodyEnd=-1}
        else{palette.take();bodyEnd=from+n}
      }
    }
  }
  return {base,colors}
}

// In an assembly, geometry is in FaceTessellations. The matching DisplayLists
// record starts with the full occurrence path, a transform, bounds and the
// occurrence's override. Aliases may omit the rest, never copy their override.
export function assemblyDisplayColors(d,entries){
  const result=new Map()
  if(!entries.length||!d?.length)return result
  const paths=new Set(entries.map(e=>e.name.toLowerCase()))
  const firstOccurrence=marker(d,occurrenceType,d.length)
  if(firstOccurrence<0)return result
  const firstFace=marker(d,faceType,d.length)
  const lists=[],palette=new Palette()
  let current,faceCount=0
  for(let i=firstOccurrence;i+4<=d.length;i++){
    if(d[i]!==255)continue
    const rec=stringAt(d,i,d.length)
    if(!rec)continue
    const name=text(d,rec)
    // A patterned instance also contains the path of its seed. Only an
    // assembly object declaration or class tag starts a new occurrence.
    if((i===firstOccurrence||tag(u16(d,i-2)))&&name.includes('@')&&/-\d+@/.test(name)){
      if(current)current.end=i
      const key=name.toLowerCase()
      const rotation=d[rec.end]
      // One byte identifies an optional 3x3 rotation. The remaining fields
      // are the translation, scale, bounding box and bounding sphere.
      const style=rec.end+114+(rotation===1?72:0)
      current={key,style,end:d.length,surfaces:[],valid:rotation===0||rotation===1}
      lists.push(current)
      if(lists.length>40000)return new Map()
    }else if(current&&isSurface(name)){
      current.surfaces.push({start:i,end:rec.end})
      if(++faceCount>1000000||current.surfaces.length>250000)return new Map()
    }
    i=rec.end-1
  }
  let faceClass=0
  for(const occ of lists){
    const {key,end,style,surfaces:faces}=occ
    if(!occ.valid||style+2>end)continue
    const override=tag(u16(d,style))?colorAt(d,style+2,end):null
    const colors=new Array(faces.length)
    let base=null,bodyStart=0,bodyEnd=0,previous=style+2
    for(let i=0;i<faces.length;i++){
      const face=faces[i]
      let p=previous+2
      if(i===bodyStart){
        if(firstFace>previous&&firstFace<face.start){
          p=firstFace
          bodyEnd=i+u16(d,p-8-faceType.length)
          if(bodyEnd>1)faceClass=u16(d,face.end+8)
          if(tag(faceClass))palette.next=(faceClass&0x7fff)+2
        }else{
          // A later body repeats both class IDs. Require that its full face
          // count fits this occurrence before associating any colours.
          p=-1
          for(let k=previous+6;k+10<=face.start;k++){
            const f=u16(d,k-2),n=u16(d,k-4)
            if(tag(f)&&(!faceClass||f===faceClass)&&n>0&&n+i<=faces.length&&
               u16(d,k-6)===f-2&&stateCount(d,k,face.start)){
              faceClass=f
              bodyEnd=i+n
              p=k
              break
            }
          }
          // Intervening components can declare additional MFC objects.
          // Don't reuse an ambiguous numeric reference across instances.
          if(i===0)palette.invalidate()
          if(p<0)break
          palette.take()
          palette.take()
        }
      }else{
        if(!tag(u16(d,previous))||u16(d,previous)!==faceClass)break
        palette.take()
      }
      if(bodyEnd>faces.length||bodyEnd<=i||p+10>face.start)break
      colors[i]=faceColor(d,p,face.start,palette)
      previous=face.end+8
      if(i+1===bodyEnd){
        const inherited=bodyColors(d,face.end,faces[i+1]?.start??end,palette)
        if(inherited.base)base=inherited.base
        if(inherited.body)for(let k=bodyStart;k<=i;k++)colors[k]??=inherited.body
        bodyStart=bodyEnd
      }
    }
    if(paths.has(key)&&!result.has(key))result.set(key,{override,base,colors})
  }
  return result
}
