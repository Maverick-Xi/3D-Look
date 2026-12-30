import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import occt from 'occt-import-js'
import {decodeModel} from '../src/importers.js'
import {checkLimit,chooseFile} from '../src/formats.js'
import {readTables} from '../src/vendor/solidworks.js'
import {makeDemo} from '../tools/demo.mjs'
import {part,assembly,table,drawing} from './synthetic.mjs'

const load=(bytes,name,options)=>decodeModel(bytes,name,options)
const kernel=await occt()
const cad=relative=>load(readFileSync('node_modules/occt-import-js/test/testfiles/'+relative),relative,{kernel})
test('SLDPRT reads a triangle strip in millimetres',async()=>{
  const m=await load(part(),'plate.SLDPRT')
  assert.equal(m.format,'SLDPRT')
  assert.equal(m.meshes[0].position[3],10)
  assert.equal(m.meshes[0].position[7],20)
  assert.equal(m.triangles,2)
})
test('empty face slots are counted and repeated assembly references share one buffer',async()=>{
  assert.equal(readTables(Buffer.concat([table(true),table()])).length,2)
  const m=await load(assembly(),'gearbox.sldasm')
  assert.equal(m.config,'主配置')
  assert.equal(m.meshes.length,2)
  assert.deepEqual(m.missing,[])
  assert.equal(m.meshes[0].position,m.meshes[1].position)
  assert.equal(m.meshes[1].matrix[12],30)
  assert.equal(m.triangles,4)
})
test('a missing part can only be resolved via the caller-provided basename',async()=>{
  const names=[]
  const doc=await load(assembly(false),'test.sldasm',{resolve:async name=>{names.push(name);return part()}})
  assert.deepEqual(names,['plate.SLDPRT'])
  assert.equal(doc.fromSibling,2)
  assert.equal(doc.triangles,4)
  await assert.rejects(load(assembly(false),'test.sldasm'),/装配/)
})
test('drawing previews are sheets, never invented 3D meshes',async()=>{
  const m=await load(drawing(),'drawing.slddrw')
  assert.equal(m.sheets.length,2)
  assert.equal(m.meshes.length,0)
})
test('STEP normalizes metre, inch and millimetre variants to mm',async()=>{
  for(const unit of ['m','in','mm']){
    const doc=await cad('cube-units/cube-'+unit+'.step')
    const x=doc.meshes[0].position.filter((_,i)=>i%3===0)
    assert.equal(doc.format,'STEP')
    assert.ok(Math.abs(Math.max(...x)-Math.min(...x)-1000)<.001)
  }
})
test('STEP AP203 and AP214 references retain 18 meshes, IGES and BREP read solids',async()=>{
  for(const path of ['cax-if/as1_pe_203.stp','cax-if/as1-oc-214.stp','cax-if/as1-tu-203.stp']){
    const m=await cad(path)
    assert.equal(m.meshes.length,18)
    assert.ok(m.triangles>1000)
  }
  assert.equal((await cad('cube-10x10mm/Cube 10x10.igs')).format,'IGES')
  assert.equal((await cad('cax-if-brep/as1_pe_203.brep')).format,'BREP')
})
// Measure the inward error at the midpoint of each polygon chord on the
// 120 mm outer rim and the 32 mm bore. Only use edges on the same circle.
function chordError({index,position:p},r,z){
  let max=0,count=0
  for(let i=0;i<index.length;i++){
    const a=3*index[i],b=3*index[i%3===2?i-2:i+1]
    if([a,b].some(j=>Math.abs(Math.hypot(p[j],p[j+1])-r)>1e-4||Math.abs(p[j+2]-z)>1e-4))continue
    count++
    max=Math.max(max,r-.5*Math.hypot(p[a]+p[b],p[a+1]+p[b+1]))
  }
  assert.ok(count>=16)
  return max
}
test('AP242 retains component colors, 120 × 120 × 52 mm bounds and quality settings',async()=>{
  const bytes=readFileSync('examples/flange.step')
  let count=0
  for(const quality of ['fast','balanced','fine']){
    const m=await load(bytes,'法兰轴承.STEP',{kernel,quality})
    assert.deepEqual(m.meshes.map(item=>item.name),['Housing','Sleeve','Retaining ring'])
    assert.deepEqual(m.meshes[0].rgb.map(c=>Math.round(c*255)),[59,108,176])
    assert.deepEqual(m.meshes[1].rgb.map(c=>Math.round(c*255)),[211,142,62])
    const lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v)
    for(const mesh of m.meshes)mesh.position.forEach((v,i)=>{
      lo[i%3]=Math.min(lo[i%3],v)
      hi[i%3]=Math.max(hi[i%3],v)
    })
    for(const [axis,want] of [120,120,52].entries())
      assert.ok(Math.abs(hi[axis]-lo[axis]-want)<(quality==='fast'?.6:.1))
    const [outer,bore]=({fast:[.25,.2],balanced:[.032,.023],fine:[.01,.0061]})[quality]
    assert.ok(chordError(m.meshes[0],60,11)<outer)
    assert.ok(chordError(m.meshes[1],16,43)<bore)
    assert.ok(m.triangles>count)
    count=m.triangles
  }
})
test('binary and text STL, OBJ with negative indices',async()=>{
  const stl=Buffer.alloc(134)
  stl.write('solid test'); stl.writeUInt32LE(1,80);stl.writeFloatLE(10,108);stl.writeFloatLE(8,124)
  assert.equal((await load(stl,'binary.STL')).triangles,1)
  assert.equal((await load(Buffer.from('solid foo\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid foo'),'part.stl')).triangles,1)
  const m=await load(Buffer.from('v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\ng 板\nf -4 -3 -2 -1\n'),'a.obj')
  assert.equal(m.triangles,2)
  assert.equal(m.meshes[0].name,'板')
})
test('the built-in sample round-trips through the static GLB reader',async()=>{
  const m=await load(new Uint8Array(await (await makeDemo()).arrayBuffer()),'a.glb')
  assert.equal(m.meshes.length,81)
  assert.ok(m.triangles>110000)
  assert.equal(m.meshes[0].matrix[0],1)
  assert.equal(m.meshes[0].path[0],'减速器壳体')
})
test('corrupt data, unsupported suffixes, oversize input and CRC mismatches',async()=>{
  for(const name of ['a.sldprt','a.glb','a.step','a.stl','a.obj','a.txt'])await assert.rejects(load(Buffer.from('bad'),name,{kernel}))
  const corrupt=part()
  corrupt[18]^=1
  await assert.rejects(load(corrupt,'a.sldprt'),/校验/)
  assert.throws(()=>checkLimit({name:'a.step',size:200*1024*1024}),/预览上限/)
  assert.equal(chooseFile([{name:'p.sldprt'},{name:'a.SLDASM'}]).name,'a.SLDASM')
})
