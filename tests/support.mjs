import assert from 'node:assert/strict'

const repo='https://github.com/Maverick-Xi/3D-Look'
const state=p=>p.evaluate(()=>[
  location.href, document.title, document.getElementById('percent').textContent,
  document.getElementById('opPanel').innerText, document.querySelectorAll('#tree .node').length
])
const ready=p=>p.locator('#tree .node').first().waitFor({state:'attached'})

// Intercept at context level so even the first navigation of a new tab stays offline.
async function html(browser,pageUrl,mobile){
  const ctx=await browser.newContext({
    locale:mobile?'en-US':'zh-CN',viewport:mobile?{width:320,height:640}:{width:1280,height:800},
    hasTouch:mobile,isMobile:mobile,offline:true
  })
  try{
    const requests=[],errors=[]
    await ctx.route(/^https?:/,r=>{
      requests.push(r.request().url())
      return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Offline test</title>'})
    })
    const p=await ctx.newPage()
    p.setDefaultTimeout(10000)
    p.on('pageerror',e=>errors.push(e.message))
    if(mobile)await p.addInitScript(()=>localStorage.setItem('look/theme','dark'))
    await p.goto(pageUrl)
    await ready(p)
    const press=el=>mobile?el.tap():el.click()
    const menu=p.locator(mobile?'#mobileMore':'#fileMore')
    const item=p.getByRole('menuitem',{name:mobile?'Support the author':'支持作者',exact:true})
    await press(p.locator('#plus'))
    await press(p.locator('#section'))
    const before=await state(p)
    assert.notEqual(before[2],'100%')
    assert.ok(before[3].length)
    await press(menu)
    assert.equal(await item.getAttribute('title'),repo)
    assert.equal(await item.locator('.destination').innerText(),'GitHub')
    assert.ok(await item.evaluate(b=>b===b.parentElement.lastElementChild&&b.scrollWidth<=b.clientWidth))
    await p.keyboard.press('Escape')
    assert.equal(await menu.getAttribute('aria-expanded'),'false')
    await press(menu)
    await p.screenshot({path:'build/ui/support-'+(mobile?'mobile':'desktop')+'.png'})
    assert.deepEqual(requests,[])
    assert.equal(ctx.pages().length,1)
    const [tab]=await Promise.all([ctx.waitForEvent('page',{timeout:10000}),press(item)])
    await tab.waitForLoadState()
    assert.equal(tab.url(),repo)
    assert.deepEqual(requests,[repo])
    assert.ok(await tab.evaluate(()=>window.opener===null&&document.referrer===''))
    await tab.close()
    assert.deepEqual(await state(p),before)
    assert.equal(await p.locator('#menu').isVisible(),false)
    // Compact layouts hide the zoom controls while a section is active.
    await press(p.locator('#section'))
    assert.equal(await p.locator('#opPanel').isVisible(),false)
    await press(p.locator('#minus'))
    assert.notEqual((await state(p))[2],before[2])
    assert.deepEqual(errors,[])
  }finally{await ctx.close()}
}

async function windows(browser){
  const url='https://3d-look.invalid/index.html'
  const p=await browser.newPage({locale:'en-US',offline:true})
  try{
    p.setDefaultTimeout(10000)
    await p.route(url,r=>r.fulfill({path:'build/desktop.html',contentType:'text/html; charset=utf-8'}))
    await p.addInitScript(()=>{
      let receive
      window.messages=[]
      window.chrome??={}
      window.chrome.webview={
        addEventListener(name,fn){if(name==='message')receive=fn},
        postMessage(m){
          window.messages.push(m)
          if(m==='ready')queueMicrotask(()=>receive({data:{type:'init',hasFiles:false,edrawings:false}}))
        }
      }
    })
    await p.goto(url)
    await ready(p)
    const before=await state(p)
    await p.locator('#fileMore').click()
    const item=p.getByRole('menuitem',{name:'Support the author',exact:true})
    assert.equal(await item.getAttribute('title'),repo)
    assert.ok(!(await p.evaluate(()=>window.messages.includes('openRepository'))))
    await p.evaluate(()=>{window.messages=[]})
    await item.press('Enter')
    assert.deepEqual(await p.evaluate(()=>window.messages),['openRepository'])
    assert.equal(p.context().pages().length,1)
    assert.deepEqual(await state(p),before)
  }finally{await p.close()}
}

export async function checkSupport(browser,pageUrl){
  await html(browser,pageUrl,false)
  await html(browser,pageUrl,true)
  await windows(browser)
  console.log('Support menu, isolated external navigation and Windows bridge OK')
}
