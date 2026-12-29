// End-to-end tests load the *built* file: page. No HTTP server is involved.
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
import {readFileSync,statSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {part,assembly,drawing} from './synthetic.mjs'
import {decodeModel} from '../src/importers.js'
const browser=await chromium.launch({
  channel:process.env.BROWSER_CHANNEL||'msedge',headless:true,
  args:['--enable-unsafe-swiftshader','--disable-background-networking','--disable-sync','--no-first-run']
})
const pageUrl=pathToFileURL(path.resolve('dist/3D-Look.html')).href
const errors=[],requests=[]
const fixture=p=>path.join('node_modules/occt-import-js/test/testfiles',p)
const file=(name,buffer)=>({name,buffer,mimeType:'application/octet-stream'})
const shot=async(p,name)=>p.screenshot({path:'build/ui/'+name+'.png'})
async function render(p){
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
}
async function page(viewport,touch=false){
  const p=await browser.newPage({viewport,deviceScaleFactor:1,hasTouch:touch,isMobile:touch,offline:true,acceptDownloads:true})
  p.setDefaultTimeout(10000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,400))})
  p.on('request',r=>{if(!/^(file:|data:|blob:)/.test(r.url()))requests.push(r.url())})
  await p.goto(pageUrl)
  await p.locator('#tree .node').first().waitFor({state:'attached'})
  await render(p)
  assert.equal(await p.locator('dialog').isVisible(),false)
  return p
}
async function open(p,input,chosenName){
  const name=chosenName||(typeof input==='string'?path.basename(input):input.name)
  await p.setInputFiles('#picker',input)
  await p.waitForFunction(name=>document.title.startsWith(name+' —')||document.querySelector('dialog').open,name)
  assert.equal(await p.locator('dialog').isVisible(),false,name+' '+(await p.locator('#dialogContent').textContent()).slice(0,160))
  await render(p)
  console.log('read',name,await p.locator('#status').innerText())
}
async function modelPixels(p){
  const [download]=await Promise.all([p.waitForEvent('download'),p.locator('#snapshot').click()])
  assert.ok(download.suggestedFilename().endsWith('.png'))
  const buf=readFileSync(await download.path())
  assert.ok(buf.length>3000)
  assert.equal(buf.readUInt32BE(),0x89504e47)
  return buf
}
async function desktop(){
  const p=await page({width:1440,height:920})
  await shot(p,'desktop')
  assert.match(await p.locator('#status').innerText(),/81 个零件/)
  const c=await p.locator('#canvas').boundingBox()
  const x=c.x+c.width/2,y=c.y+c.height*.45
  const click=id=>p.locator('#'+id).click()
  const snap=await modelPixels(p)
  await p.mouse.move(x,y)
  await p.mouse.down()
  await p.mouse.move(x+180,y-110,{steps:9})
  await p.mouse.up()
  await p.waitForTimeout(180)
  assert.equal(snap.equals(await modelPixels(p)),false,'drag should rotate')
  await p.mouse.move(x,y)
  await p.mouse.wheel(0,-180)
  await p.waitForFunction(()=>parseInt(document.querySelector('#percent').innerText)>100)
  await click('reset')
  await p.waitForTimeout(390)
  await click('theme')
  await click('section')
  await p.locator('[data-axis=y]').click()
  await click('flip')
  await p.locator('#adjust').fill('42')
  assert.equal(await p.locator('#amount').innerText(),'42%')
  await p.waitForTimeout(230)
  await shot(p,'cut')
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('#opPanel').isVisible(),false)
  await click('theme')
  await click('explode')
  assert.equal(await p.locator('#adjust').inputValue(),'35')
  await p.locator('#adjust').fill('64')
  await p.waitForTimeout(210)
  await shot(p,'exploded')
  await click('end')
  await click('reset')
  await p.waitForTimeout(390)
  await click('measure')
  await p.mouse.click(x,y)
  await p.mouse.click(x+60,y+40)
  await p.locator('#measureValue').waitFor()
  assert.match(await p.locator('#measureValue').innerText(),/mm/)
  await shot(p,'measure')
  await click('clearPoints')
  assert.equal(await p.locator('#distanceLine').isVisible(),false)
  await click('end')
  await p.locator('#filter').fill('太阳轮  Z18')
  if(!await p.locator('#tree .node').count())await p.locator('#filter').fill('Z18')
  await p.locator('#tree .node').last().locator('.part').dblclick()
  await p.waitForFunction(()=>parseInt(document.querySelector('#percent').innerText)>150)
  await click('isolatePart')
  assert.match(await p.locator('#status').innerText(),/1 \/ 81/)
  await click('showAll')
  await click('hidePart')
  assert.match(await p.locator('#status').innerText(),/80 \/ 81/)
  await click('showAll')
  await p.locator('#filter').fill('')
  await click('reset')
  await click('style')
  await p.getByRole('menuitem',{name:'着色带边线'}).click()
  await render(p)
  await shot(p,'edges')
  await click('style')
  await p.getByRole('menuitem',{name:'三角线框'}).click()
  assert.match(await p.locator('#style').innerText(),/线框/)
  await click('style')
  await p.getByRole('menuitem',{name:'半透明'}).click()
  await render(p)
  await click('reset')
  await click('view')
  await p.getByRole('menuitem',{name:/前视图/}).click()
  await p.waitForTimeout(390)
  await click('closePanel')
  await p.locator('#openPanel').waitFor()
  await click('openPanel')
  await click('filename')
  await click('exportHere')
  const [download]=await Promise.all([p.waitForEvent('download'),click('saveGLB')])
  const data=readFileSync(await download.path())
  const m=await decodeModel(data,'roundtrip.glb')
  assert.equal(m.meshes.length,81)
  assert.ok(m.triangles>110000)
  await open(p,file('导出再读.glb',data))
  await open(p,file('中文零件.SLDPRT',part()))
  assert.match(await p.locator('#infoBody').innerText(),/10/)
  await open(p,file('缓存装配体.SLDASM',assembly()))
  assert.match(await p.locator('#status').innerText(),/2 个零件/)
  await open(p,[file('plate.SLDPRT',part()),file('外部装配.sldasm',assembly(false))],'外部装配.sldasm')
  await open(p,file('图纸.SLDDRW',drawing()))
  await click('nextSheet')
  assert.equal(await p.locator('#pageLabel').innerText(),'2 / 2')
  await click('plus')
  assert.equal(await p.locator('#percent').innerText(),'125%')
  await open(p,fixture('cax-if/as1_pe_203.stp'))
  await open(p,fixture('cax-if/as1-oc-214.stp'))
  assert.match(await p.locator('#status').innerText(),/18 个零件/)
  await open(p,'examples/flange.step')
  assert.match(await p.locator('#status').innerText(),/3 个零件/)
  await p.locator('#collapseTree').click()
  await render(p)
  await shot(p,'step')
  await open(p,fixture('cube-units/cube-in.step'))
  assert.match(await p.locator('.dims').innerText(),/1,000/)
  await open(p,fixture('cube-10x10mm/Cube 10x10.igs'))
  await open(p,fixture('cax-if-brep/as1_pe_203.brep'))
  await open(p,file('模型.obj',Buffer.from('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n')))
  const retained=await p.title()
  await p.setInputFiles('#picker',file('损坏.step',Buffer.from('not STEP')))
  await p.locator('dialog').waitFor()
  assert.match(await p.locator('#dialogHead').innerText(),/无法打开模型/)
  await click('closeDialog')
  assert.equal(await p.title(),retained)
  // A successful read must not take over after cancellation.
  await p.setInputFiles('#picker',fixture('cax-if/as1-oc-214.stp'))
  await p.keyboard.press('Escape')
  await p.waitForTimeout(700)
  assert.equal(await p.title(),retained)
  await click('settings')
  await p.locator('[data-quality=fast]').click()
  await click('settingsDone')
  await click('help')
  await click('tryDemo')
  await p.locator('#demoBadge').waitFor()
  await p.close()
  console.log('Desktop actions OK')
}
async function phone(){
  const p=await page({width:390,height:844},true)
  await shot(p,'mobile')
  assert.equal(await p.locator('#sidebar').isVisible(),false)
  await p.locator('#openPanel').tap()
  assert.equal(await p.locator('#sidebar').isVisible(),true)
  await p.locator('#closePanel').tap()
  const client=await p.context().newCDPSession(p)
  const touch=(type,coords)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:coords.map(([x,y],id)=>({x,y,id}))})
  const cube=await p.locator('#cube').innerHTML()
  await touch('touchStart',[[147,380]])
  await touch('touchMove',[[226,400]])
  await touch('touchEnd',[])
  await render(p)
  assert.notEqual(await p.locator('#cube').innerHTML(),cube)
  await touch('touchStart',[[135,334],[239,391]])
  await touch('touchMove',[[83,281],[297,435]])
  await touch('touchEnd',[])
  await render(p)
  assert.ok(parseInt(await p.locator('#percent').innerText())>130)
  await p.locator('#reset').tap()
  await p.locator('#section').tap()
  await p.locator('[data-axis=z]').tap()
  await p.waitForTimeout(450)
  await shot(p,'mobile-cut')
  await p.locator('#end').tap()
  await open(p,fixture('cube-units/cube-mm.step'))
  await open(p,file('mobile.SLDASM',assembly()))
  for(const [width,height] of [[320,650],[415,910],[844,390],[655,342],[1080,690]]){
    await p.setViewportSize({width,height})
    await render(p)
    for(const id of ['#open','#dock','#zoom','#compass']){
      const r=await p.locator(id).boundingBox()
      assert.ok(r&&r.x>=0&&r.y>=0&&r.x+r.width<=width+1&&r.y+r.height<=height+1,id+' outside '+width)
    }
  }
  await p.close()
  console.log('Touch and rotation OK')
}
// Exercise the APK's JS adapter with a mock document picker. The mock accepts
// bytes only from the page under test. The Java host is tested separately.
async function androidSave(){
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,offline:true})
  p.setDefaultTimeout(10000)
  const url='https://appassets.androidplatform.net/index.html'
  await p.route(url,r=>r.fulfill({path:'dist/3D-Look.html',contentType:'text/html; charset=utf-8'}))
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{
    window.LookAndroid={
      begin(name,size){
        window.job={name,size,blocks:[]}
        return true
      },
      write(b64){
        if(b64.length>262144)return false
        window.job.blocks.push(b64)
        return true
      },
      finish(){return true},
      fullscreen(enabled){window.fullscreenMode=enabled}
    }
  })
  await p.goto(url)
  await p.locator('#tree .node').first().waitFor({state:'attached'})
  const click=id=>p.locator('#'+id).tap()
  const back=()=>p.evaluate(()=>window.lookBack())
  await click('mobileMore')
  assert.equal(await back(),true)
  await click('section')
  assert.equal(await back(),true)
  assert.equal(await back(),false)
  await click('filename')
  assert.equal(await back(),true)
  await click('mobileMore')
  await p.getByRole('menuitem',{name:'全屏预览'}).tap()
  assert.equal(await p.evaluate(()=>window.fullscreenMode),true)
  assert.equal(await back(),true)
  assert.equal(await p.evaluate(()=>window.fullscreenMode),false)
  for(const chosen of [false,true]){
    await click('filename')
    await click('exportHere')
    await click('saveGLB')
    await p.evaluate(b=>window.lookSave(b),chosen)
    const job=await p.evaluate(()=>window.job)
    if(!chosen){assert.equal(job.blocks.length,0);continue}
    const glb=Buffer.concat(job.blocks.map(b64=>Buffer.from(b64,'base64')))
    assert.equal(glb.length,job.size)
    assert.match(job.name,/\.glb$/)
    assert.equal((await decodeModel(glb,job.name)).meshes.length,81)
  }
  await p.close()
  console.log('Android document bridge OK')
}
mkdirSync('build/ui',{recursive:true})
try{
  assert.ok(statSync('dist/3D-Look.html').size<8*1048576)
  await desktop()
  await phone()
  await androidSave()
  assert.deepEqual(errors,[])
  assert.deepEqual(requests,[])
  console.log('Offline file test passed, no HTTP(S) requests')
}finally{await browser.close()}
