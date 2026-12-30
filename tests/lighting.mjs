// Pixel regression test for orthographic lighting. Render the same points
// before and after an exact pixel translation and a 3x pointer-centred zoom.
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {writeFileSync,readFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'

mkdirSync('build/lighting',{recursive:true})
const harness=await build({entryPoints:['tests/render-probe.js'],bundle:true,write:false,format:'iife',minify:true})
const prefix='build/lighting/'
writeFileSync(prefix+'probe.html','<!DOCTYPE html><meta charset="utf-8"><style>body{margin:0}canvas{display:block;width:960px;height:640px}</style><canvas></canvas><script src="probe.js"></script>')
writeFileSync(prefix+'probe.js',harness.outputFiles[0].contents)
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',
  args:['--enable-unsafe-swiftshader','--disable-background-networking','--disable-sync','--no-first-run']})
try{
  const p=await browser.newPage({viewport:{width:960,height:640},offline:true})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))})
  await p.goto(pathToFileURL(path.resolve(prefix+'probe.html')).href)
  const model=readFileSync('build/demo.glb').toString('base64')
  const result=await p.evaluate(data=>window.probe(data),model)
  for(const [key,value] of Object.entries(result.images))
    writeFileSync(prefix+key+'.png',Buffer.from(value.split(',')[1],'base64'))
  console.log('mean absolute channel difference (0–255)',result.metrics)
  assert.deepEqual(errors,[])
  console.log('16x ledge contrast',result.ledge)
  assert.ok(result.ledge.bleed<1,'ambient shadow leaked onto the raised face')
  assert.ok(result.ledge.shadow>12,'the shadow beneath the ledge was lost')
  const widths=result.widths
  console.log('drawing buffer widths',widths)
  assert.equal(widths.during,widths.normal)
  assert.ok(widths.balanced>=widths.normal*1.3&&widths.fine>widths.balanced)
  assert.equal(widths.fast,widths.normal)
  for(const [name,diff] of Object.entries(result.metrics)){
    assert.ok(diff.samples>1000,name+' has too few matching model pixels')
    if(name==='turn'||name==='ao')assert.ok(diff.avg>1,name+' should affect shading')
    else assert.ok(diff.avg<.6&&diff.outliers<.01,name+' caused relighting')
  }
  assert.ok(result.cached,'a pan or zoom should reuse the occlusion texture')
  assert.ok(result.rotationInvalidated,'orientation must refresh the occlusion texture')
  assert.ok(result.visibilityInvalidated,'visibility must refresh the occlusion texture')
  assert.ok(result.pointerError<1e-4,'the model point under the cursor drifted on rapid zoom')
  assert.equal(result.glError,0)
}finally{await browser.close()}
