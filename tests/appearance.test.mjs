import test from 'node:test'
import assert from 'node:assert/strict'
import {decodeModel} from '../src/importers.js'
import {linearToSrgb} from '../src/formats.js'
import {assembly,part,table,coloredPart,coloredAssembly} from './synthetic.mjs'

const bytes=rgb=>Array.from(rgb,c=>Math.round(c*255))
const faces=mesh=>{
  assert.ok(mesh.colors instanceof Uint16Array)
  const result=[]
  for(let i=0;i<mesh.colors.length;i+=18){
    const color=mesh.colors.slice(i,i+3)
    for(let j=i;j<i+18;j+=3)assert.deepEqual(mesh.colors.slice(j,j+3),color)
    result.push(bytes(Array.from(color,v=>linearToSrgb(v/65535))))
  }
  return result
}
const readPart=options=>decodeModel(coloredPart(options),'plate.SLDPRT')
const readAssembly=(options,resolve)=>decodeModel(coloredAssembly(options),'pack.SLDASM',{resolve})
const red=[220,10,8],blue=[18,59,210],black=[0,0,0],dark=[2,4,6]

test('SLDPRT face overrides, shared references, explicit black and dark colours',async()=>{
  const doc=await readPart({faces:[red,57,null,black,dark]})
  assert.equal(doc.colorParts,1)
  assert.equal(doc.triangles,10)
  assert.deepEqual(faces(doc.meshes[0]),[red,red,blue,black,dark])
  const uniform=await readPart({faces:[black,57,57]})
  assert.deepEqual(bytes(uniform.meshes[0].rgb),black)
  assert.equal(uniform.meshes[0].colors,undefined)
})
test('body colour is inherited only on faces without individual paint',async()=>{
  const doc=await readPart({faces:[null,red,null],tint:dark})
  assert.deepEqual(faces(doc.meshes[0]),[dark,red,dark])
  const asm=await readAssembly({tint:dark,second:null})
  assert.deepEqual(asm.meshes.map(m=>bytes(m.rgb)),[dark,dark])
})
test('an empty face descriptor cannot shift later colours',async()=>{
  const doc=await readPart({faces:[dark,red,blue],empty:0})
  assert.equal(doc.triangles,4)
  assert.deepEqual(faces(doc.meshes[0]),[red,blue])
  const asm=await readAssembly({faces:[red,black],second:null})
  assert.deepEqual(asm.meshes.map(m=>bytes(m.rgb)),[black,black])
})
test('a corrupt edge count disables uncertain references and keeps valid triangles',async()=>{
  const doc=await readPart({faces:[red,dark,57,[255,255,255,255]],invalid:1})
  assert.equal(doc.triangles,8)
  assert.deepEqual(faces(doc.meshes[0]),[red,blue,blue,blue])
  assert.equal((await decodeModel(part(),'a.sldprt')).colorParts,0)
  assert.equal((await decodeModel(assembly(),'a.sldasm')).colorParts,0)
})
test('SLDASM per-instance paint wins over sibling colours without bleeding to aliases',async()=>{
  const doc=await readAssembly({first:black,second:null,base:blue},async()=>coloredPart({base:red,faces:[null]}))
  assert.equal(doc.colorParts,2)
  assert.equal(doc.meshes[0].position,doc.meshes[1].position)
  assert.deepEqual(doc.meshes.map(m=>bytes(m.rgb)),[black,blue])
  const reversed=await readAssembly({first:null,second:dark,base:red})
  assert.deepEqual(reversed.meshes.map(m=>bytes(m.rgb)),[red,dark])
})
test('assembly face palettes share buffers, but component overrides stay independent',async()=>{
  const options={faces:[red,blue],second:null,tables:[table(),table(false,.012)]}
  const doc=await readAssembly(options)
  assert.deepEqual(faces(doc.meshes[0]),[red,blue])
  assert.equal(doc.meshes[0].colors,doc.meshes[1].colors)
  const tinted=await readAssembly({...options,second:dark})
  assert.deepEqual(faces(tinted.meshes[0]),[red,blue])
  assert.deepEqual(bytes(tinted.meshes[1].rgb),dark)
  assert.equal(tinted.meshes[1].colors,undefined)
})
test('incomplete, mismatched and unrelated assembly records cannot recolour another part',async()=>{
  for(const options of [{alias:'nested-1@other/plate-2@pack'},{truncate:7},{faces:[blue],second:null}]){
    const doc=await readAssembly({...options,base:red})
    assert.deepEqual(doc.meshes.map(m=>bytes(m.rgb)),[red,red])
  }
})
test('matching sibling face colours supplement a bare assembly without changing its shape',async()=>{
  const tables=[table(),table(false,.012),table(false,.024)]
  const doc=await decodeModel(assembly(true,tables),'pack.sldasm',{resolve:async()=>coloredPart()})
  assert.equal(doc.triangles,12)
  assert.equal(doc.fromSibling,0)
  assert.deepEqual(faces(doc.meshes[0]),[red,red,blue])
  assert.equal(doc.meshes[0].colors,doc.meshes[1].colors)
})
test('a pattern seed path inside an occurrence does not start a new component',async()=>{
  const doc=await readAssembly({base:red,second:blue,seed:'plate-2@pack'})
  assert.deepEqual(doc.meshes.map(m=>bytes(m.rgb)),[red,blue])
  assert.equal(doc.colorParts,2)
})
