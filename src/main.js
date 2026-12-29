import {android,saveAndroid} from './android.js'
import {gunzipSync} from 'fflate'
import {Vector3} from 'three'
import {Viewer} from './viewer.js'
import {readGlb} from './glb.js'
import {FORMATS,CAD,SW,checkLimit,ext,titleOf,mm,sizeOf,chooseFile} from './formats.js'
import {$,icon,escape as esc,menu,modal,button,segment,dims,row,notify,bindWidgets,closeMenu,orient,Tree,Paper} from './widgets.js'

const host=location.origin==='https://3d-look.invalid'?window.chrome?.webview:null
const compact=matchMedia('(max-width:860px),(max-height:490px)')
const small=()=>matchMedia('(pointer:coarse) and (max-width:1080px)').matches
const storage={
  get(key,def){try{return localStorage.getItem('look/'+key)??def}catch{return def}},
  set(key,value){try{localStorage.setItem('look/'+key,value)}catch{}}
}
let quality=storage.get('quality','balanced')
let gridOn=storage.get('grid','on')==='on'
let dark=storage.get('theme','light')==='dark'
let files=[],current=null,doc=null,worker=null,task=0,timer,hasED=false
let viewer,tree,paper,selection=null,tool='',points=[],section,solo=null
let presenting=false
const ready=()=>!!doc&&!!viewer?.items.length&&!paper.urls
const selectedIds=()=>selection?.ids||[]
const isBusy=()=>!$('loading').hidden
const isPaper=()=>!!paper.urls
const modeList=[
 ['solid','实体着色','Box'],['edges','着色带边线','Cuboid'],['wire','三角线框','Triangle'],['xray','半透明','Blend']
]
const viewList=[['front','前视图'],['rear','后视图'],['left','左视图'],['right','右视图'],['top','俯视图'],['bottom','仰视图'],['iso','等轴测']]
const actions=(...values)=>'<div class="actions">'+values.join('')+'</div>'
const note=(s,warn=false)=>'<div class="note '+(warn?'warn':'')+'">'+esc(s)+'</div>'
const localized=n=>n.toLocaleString('zh-CN')
const setClick=(id,f)=>{$(id).onclick=f}
const setHidden=(id,v)=>$(id).toggleAttribute('hidden',!!v)
function setTheme(value){
  dark=!!value
  document.documentElement.classList.toggle('dark',dark)
  $('theme').innerHTML=icon(dark?'Sun':'Moon')
  $('theme').title=dark?'切换浅色模式':'切换深色模式'
  storage.set('theme',dark?'dark':'light')
  if(viewer){
    viewer.dark=dark
    if(ready())viewer.style(viewer.mode,true)
  }
}
function setGrid(value){
  gridOn=!!value
  document.body.classList.toggle('no-grid',!gridOn)
  $('grid').setAttribute('aria-pressed',String(gridOn))
  storage.set('grid',value?'on':'off')
}
function togglePanel(open){
  if(compact.matches)document.body.classList.toggle('drawer',open??!document.body.classList.contains('drawer'))
  else if(open===undefined)document.body.classList.toggle('collapsed')
  else document.body.classList.toggle('collapsed',!open)
}
function choose(){
  closeMenu()
  $('dialog').close()
  if(host)host.postMessage('pick')
  else $('picker').click()
}
function openED(file=current){
  if(!host||!file?.url||!hasED)return
  host.postMessage('edraw/'+file.url.split('/data/')[1])
}
function allowED(file=current){return !!(file?.url&&host&&hasED&&SW.includes(ext(file.name)))}
function showError(e,file){
  const retry=!!file?.size&&FORMATS.includes(ext(file.name))
  modal('无法打开模型','<h3>'+esc(file?.name||'文件读取失败')+'</h3>'+note(e.message,true)+
    (doc?'<p class="source">已保留上一个模型。</p>':'')+
    actions(button('chooseAgain','选择其他文件','FolderOpen'),allowED(file)?button('tryED','用 eDrawings 查看','ExternalLink'):'',
    retry&&quality!=='fast'&&CAD.includes(ext(file.name))?button('retryFast','快速模式重试'):''))
  setClick('chooseAgain',choose)
  if($('tryED'))setClick('tryED',()=>openED(file))
  if($('retryFast'))setClick('retryFast',()=>{setQuality('fast');loadFiles([file])})
}
function cancelLoad(){
  task++
  if(worker){worker.terminate();worker=null}
  clearTimeout(timer)
  setHidden('loading',true)
}
function loadFiles(list,chosen){
  if(!list.length)return
  cancelLoad()
  $('dialog').close()
  document.body.classList.remove('drawer')
  const id=task, file=chosen||chooseFile(list)
  try{
    checkLimit(file,small())
    const cad=CAD.includes(ext(file.name))
    const refs=ext(file.name)==='sldasm'?list.filter(f=>ext(f.name)==='sldprt'):[]
    const parts=cad?[$('occt-loader').textContent,'\n;']: []
    parts.push($('cad-worker').textContent)
    const url=URL.createObjectURL(new Blob(parts,{type:'text/javascript'}))
    try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
    $('progress').textContent='正在读取本地文件'
    $('progressFile').textContent=file.name+' · '+sizeOf(file.size)
    timer=setTimeout(()=>{if(task===id)setHidden('loading',false)},140)
    const error=e=>{if(task!==id)return;cancelLoad();showError(e,file)}
    worker.onerror=e=>{e.preventDefault();error(Error('本地解析线程未能启动。请使用新版 Edge、Chrome 或 Windows 版。'))}
    worker.onmessageerror=()=>error(Error('模型传输失败，可能超出当前设备的可用内存。'))
    worker.onmessage=({data})=>{
      if(task!==id)return
      if(data.progress){$('progress').textContent=data.progress;return}
      if(data.error){error(Error(data.error));return}
      try{
        mount(data.doc,file)
        files=list
        cancelLoad()
      }catch(e){error(e)}
    }
    worker.postMessage({file,files:refs,quality,wasm:cad?$('occt-wasm').textContent:null})
  }catch(e){cancelLoad();showError(e,file)}
}
function demo(){
  cancelLoad()
  $('dialog').close()
  const compressed=$('demo-file').textContent
  const lanes=gunzipSync(Uint8Array.fromBase64?Uint8Array.fromBase64(compressed):Uint8Array.from(atob(compressed),c=>c.charCodeAt(0)))
  const data=new Uint8Array(lanes.length)
  let next=0
  for(let i=0;i<12;i++)for(let j=i;j<data.length;j+=12)data[j]=lanes[next++]+(data[j-12]||0)
  const model=readGlb(data)
  model.isDemo=true
  model.triangles=model.meshes.reduce((n,m)=>n+(m.index?.length??m.position.length/3)/3,0)
  model.meshes.forEach(m=>m.alpha=1)
  mount(model,{name:'行星减速器.glb',size:data.length,isDemo:true})
}
function mount(next,file){
  $('toast').hidden=true
  if(next.sheets?.length){
    viewer.clear()
    tree.clear()
    paper.load(next)
    setHidden('edraw',!allowED(file))
  }else{
    viewer.load(next)
    paper.clear()
    tree.load(titleOf(file.name),viewer.items,next.isDemo)
  }
  current=file
  doc=next
  selection=null;solo=null;tool='';points=[];section=null
  $('fileTitle').textContent=file.name
  $('filename').title=file.name+' · 查看文件信息'
  document.title=file.name+' — 3D Look'
  $('demoBadge').hidden=!doc.isDemo
  $('snapshot').disabled=isPaper()
  $('explode').disabled=viewer.items.length<2
  $('warning').hidden=!doc.missing?.length
  if(doc.missing?.length)$('warning').querySelector('span').textContent='缺少 '+doc.missing.length+' 项引用'
  if(next.fromSibling&&!doc.missing?.length)notify('已使用引用零件补充装配，请核对显示配置。')
  if(next.assumed)notify(next.format+' 不含统一的单位标记，按毫米预览。')
  if(next.note&&!next.assumed)notify(next.note)
  $('inputHints').hidden=$('touchHints').hidden=isPaper()
  refreshSelection()
  refreshTools()
  modelInfo()
  if(!isPaper())setMode('solid')
}
function onFrame(){
  if(!ready())return
  orient(viewer.camera)
  const ratio=viewer.fitSpan/viewer.span
  $('percent').textContent=Math.round(100*ratio)+'%'
  const shadow=$('shadow'), v=viewer
  shadow.hidden=!!(v.section||v.explosion||v.mode==='wire'||v.mode==='xray'||ratio>1.6||v.items.every(it=>!it.mesh.visible))
  if(!shadow.hidden){
    const [x,y]=v.project(new Vector3())
    const half=Math.min(v.h*.37,v.w*.4)*ratio
    shadow.style.left=x+'px'
    shadow.style.top=(y+half*1.035)+'px'
    shadow.style.width=half*1.95+'px'
    shadow.style.height=half*.18+'px'
  }
  if(tool==='measure')renderMeasurement()
}
function modelInfo(){
  if(!doc)return
  let html=row('文件格式',doc.format)+row('文件大小',sizeOf(current.size))
  if(ready()){
    const v=viewer.box.getSize(new Vector3())
    html+=row('三角面数',localized(doc.triangles))+'<div class="data sizeLabel">包围盒估算'+(doc.assumed?' (假定 mm)':' (mm)')+'</div>'+dims(v)
  }else html+=row('预览类型','内嵌二维图')+row('预览页数',doc.sheets.length)
  $('infoBody').innerHTML=html
  status()
}
function status(){
  if(!doc)return
  const sep='<i class="divider"></i>'
  if(isPaper()){
    $('status').innerHTML='内嵌二维预览'+sep+'拖动平移 · 滚轮或双指缩放'
    return
  }
  const n=viewer.items.length,shown=viewer.items.filter(i=>i.mesh.visible).length
  $('showAll').hidden=n===shown
  $('status').innerHTML=icon('Box')+(shown===n?n:shown+' / '+n)+' 个零件'+sep+
    '<span class="optional">正交投影</span><i class="divider optional"></i>'+(doc.assumed?'假定 mm':'毫米 mm')
}
function select(n,reveal=false){
  if(!ready())return
  if(tool==='measure')endTool()
  selection=n
  viewer.highlight(selectedIds())
  tree.setSelected(n,reveal)
  refreshSelection()
}
function onPick(hit){
  if(!ready())return
  if(tool==='measure'){
    if(!hit){notify('请点击模型表面。');return}
    if(points.length===2)points=[]
    points.push(hit)
    renderMeasurement()
    return
  }
  const node=hit?tree.leaves[hit.id]:null
  select(selection===node?null:node,true)
}
function refreshSelection(){
  $('selection').hidden=!selection
  $('selectedName').textContent=selection?.label||''
  $('selectedName').title=selection?.label||''
  if(selection){
    const hidden=selectedIds().every(i=>!viewer.items[i].mesh.visible)
    $('hidePart').innerHTML=icon(hidden?'Eye':'EyeOff')
    $('hidePart').title=hidden?'显示 (H)':'隐藏 (H)'
    $('hidePart').setAttribute('aria-label',hidden?'显示':'隐藏')
    $('isolatePart').disabled=selectedIds().length===viewer.items.length
    $('focusPart').disabled=hidden
  }
  status()
}
function visibility(ids,visible){
  if(!ready())return
  if(tool==='measure')endTool()
  viewer.show(ids,visible)
  if(!visible&&selection?.ids.every(i=>!viewer.items[i].mesh.visible))select(null)
  else{tree.render();refreshSelection()}
}
function showAll(){
  if(!ready())return
  solo=null
  visibility(viewer.items.map(i=>i.id),true)
}
function isolate(){
  if(!ready()||!selection)return
  if(solo&&solo.node===selection){
    viewer.items.forEach((v,i)=>v.mesh.visible=solo.previous[i])
    solo=null
  }else{
    solo={node:selection,previous:solo?.previous||viewer.items.map(v=>v.mesh.visible)}
    const ids=new Set(selectedIds())
    viewer.items.forEach(it=>it.mesh.visible=ids.has(it.id))
  }
  viewer.fit()
  tree.render()
  refreshSelection()
}
function switchVisible(){
  if(!selection)return
  visibility(selectedIds(),!selectedIds().some(i=>viewer.items[i].mesh.visible))
}
function setMode(mode){
  if(!ready())return
  viewer.style(mode)
  const [,text,ic]=modeList.find(m=>m[0]===viewer.mode)
  $('style').innerHTML=icon(ic)+'<span>'+text+'</span>'+icon('ChevronDown')
}
function reset(){
  if(isPaper()){paper.reset();return}
  if(!ready())return
  endTool()
  solo=null
  select(null)
  for(const it of viewer.items)it.mesh.visible=!it.hidden
  if(viewer.items.every(it=>!it.mesh.visible))for(const it of viewer.items)it.mesh.visible=true
  tree.render()
  viewer.nav='orbit'
  viewer.home()
  status()
  refreshTools()
  setMode('solid')
}
function fitting(ids){
  if(isPaper()){paper.reset();return}
  if(!ready())return
  if(viewer.items.every(it=>!it.mesh.visible))showAll()
  viewer.fit(null,ids)
}
function zoom(k){if(isPaper())paper.zoom(1/k);else if(ready())viewer.zoom(k)}
function refreshTools(){
  const isMeasuring=tool==='measure'
  for(const id of ['orbit','pan','measure','section','explode']){
    const active=tool===id||(!isMeasuring&&viewer.nav===id)
    $(id).classList.toggle('active',active)
    $(id).setAttribute('aria-pressed',String(active))
  }
  $('canvas').classList.toggle('measuring',isMeasuring)
  $('measureLayer').hidden=!isMeasuring
  $('opPanel').hidden=!tool
  $('viewport').classList.toggle('withTool',!!tool)
}
function endTool(){
  if(tool==='section')viewer.setSection(null)
  if(tool==='explode')viewer.explode(0)
  if(tool==='measure')viewer.nav='orbit'
  tool=''
  points=[]
  refreshTools()
}
function navigation(mode){
  if(tool==='measure')endTool()
  viewer.nav=mode
  refreshTools()
}
function startTool(next){
  if(!ready()||$(next).disabled)return
  const prev=tool
  endTool()
  if(prev===next)return
  if(selection)select(null)
  tool=next
  const el=$('opPanel')
  const end='<button class="icon" id="end" title="退出 (Esc)" aria-label="退出">'+icon('X')+'</button>'
  const slider=(value)=>`<input type="range" id="adjust" min="0" max="100" value="${value}" aria-label="${next==='section'?'剖切位置':'爆炸程度'}"><output id="amount">${value}%</output>`
  if(next==='section'){
    section={axis:'x',flip:false,ratio:.5}
    el.innerHTML='<span class="opTitle">剖切</span>'+segment([['x','X'],['y','Y'],['z','Z']],'x','axis')+
      slider(50)+'<button class="icon" id="flip" aria-label="反向剖切" title="反向剖切">'+icon('ArrowLeftRight')+'</button>'+end
    const update=()=>{viewer.setSection(section);viewer.moving()}
    for(const a of el.querySelectorAll('[data-axis]'))a.onclick=()=>{
      section.axis=a.dataset.axis
      for(const b of el.querySelectorAll('[data-axis]'))b.classList.toggle('active',b===a)
      update()
    }
    setClick('flip',()=>{section.flip=!section.flip;$('flip').classList.toggle('active',section.flip);update()})
    $('adjust').oninput=e=>{section.ratio=+e.target.value/100;$('amount').textContent=e.target.value+'%';update()}
    update()
  }
  if(next==='explode'){
    el.innerHTML='<span class="opTitle">爆炸</span>'+segment([['radial','径向'],['x','X'],['y','Y'],['z','Z']],viewer.explodeAxis,'spread')+slider(35)+end
    for(const b of el.querySelectorAll('[data-spread]'))b.onclick=()=>{
      viewer.offsets(b.dataset.spread)
      viewer.explode(+$('adjust').value/100)
      for(const a of el.querySelectorAll('[data-spread]'))a.classList.toggle('active',a===b)
    }
    $('adjust').oninput=e=>{$('amount').textContent=e.target.value+'%';viewer.explode(+e.target.value/100)}
    viewer.explode(.35)
  }
  if(next==='measure'){
    viewer.nav='measure'
    el.innerHTML='<span id="measureHint" class="optext"></span><button class="icon" title="重新测量" id="clearPoints" aria-label="重新测量">'+icon('RotateCcw')+'</button>'+end
    setClick('clearPoints',()=>{points=[];renderMeasurement()})
    renderMeasurement()
  }
  setClick('end',endTool)
  refreshTools()
}
function renderMeasurement(){
  setHidden('pointA',points.length<1)
  for(const id of ['pointB','distanceLine','measureValue'])setHidden(id,points.length<2)
  const coords=points.map((p,i)=>{
    const [x,y]=viewer.project(p.point)
    const s=$(i?'pointB':'pointA').style
    s.left=x+'px';s.top=y+'px'
    const line=$('distanceLine')
    line.setAttribute('x'+(i+1),x)
    line.setAttribute('y'+(i+1),y)
    return [x,y]
  })
  if(points.length<2){
    $('measureHint').textContent=points.length?'已选起点，请点击终点':'点选模型表面两点，靠近顶点时吸附'
    return
  }
  const d=points[0].point.distanceTo(points[1].point)
  const label=$('measureValue')
  label.style.left=(coords[0][0]+coords[1][0])/2+'px'
  label.style.top=(coords[0][1]+coords[1][1])/2+'px'
  label.textContent='≈ '+mm(d)+' mm'
  $('measureHint').textContent='网格估算 '+mm(d)+' mm'+(doc.assumed?'（假定单位）':'')+' · 再点重测'
}

function download(blob,name){
  if(android){saveAndroid(blob,name,notify);return}
  const url=URL.createObjectURL(blob)
  const a=document.createElement('a')
  a.href=url;a.download=name
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),60000)
}
async function snapshot(){
  if(!ready())return
  try{download(await viewer.snapshot(),titleOf(current.name)+'-视图.png')}
  catch{notify('截图失败，请重试。')}
}
function exportModel(){
  if(!ready())return
  const text='仅导出当前可见的三角网格、位置与颜色。会保留爆炸位置，剖切效果和测距标记不写入文件。'
  modal('导出轻量 GLB','<p>'+text+'</p>'+note('适合传到手机离线查看。导出的网格无法还原实体特征，不能作为加工依据。')+
    actions(button('saveGLB','保存 GLB','Download')))
  setClick('saveGLB',()=>{
    try{
      const blob=viewer.glb()
      download(blob,titleOf(current.name)+'-预览.glb')
      $('dialog').close()
    }catch(e){$('dialog').close();notify(e.message)}
  })
}
function fileInfo(){
  if(!doc)return
  const data=row('文件名',current.name)+row('格式',doc.format)+row('大小',sizeOf(current.size))+
    (ready()?row('三角面数',localized(doc.triangles))+row('零件或实体',viewer.items.length):row('内嵌图页',doc.sheets.length))+
    (doc.config?row('装配配置',doc.config):'')
  let extra=''
  if(SW.includes(ext(current.name))){
    extra+=note(isPaper()?'显示源文件内嵌的二维位图，清晰度和页数由保存时的内容决定。': '显示保存时的三角网格。不同的配置、隐藏状态和外观可能与 SolidWorks 重建结果不同。')
    if(doc.fromSibling)extra+=note('有 '+doc.fromSibling+' 个实例从配套零件或内部引用中补充，建议核对零件配置。',true)
    if(doc.missing?.length)extra+=note('缺少显示数据，以下引用未显示。可同时选择装配和零件文件重新加载。'+doc.missing.slice(0,30).join('、')+(doc.missing.length>30?' 等':''),true)
  }else if(doc.isDemo)extra+=note('内置装配示例，省略前盖以便观察传动结构。仅用于演示浏览操作。')
  else if(doc.format==='GLB')extra+=note('仅预览内嵌静态三角网格和底色。')
  if(doc.assumed)extra+=note('网格未声明单位，包围盒与测距均按毫米估算。',true)
  if(doc.note)extra+=note(doc.note)
  if(doc.quality)extra+=row('解析精度',({fast:'快速',balanced:'均衡',fine:'精细'})[doc.quality])
  const others=files.filter(f=>!f.sibling&&f!==current&&FORMATS.includes(ext(f.name)))
  if(others.length)extra+='<h3>本次选择的其他文件</h3><div class="choices">'+others.slice(0,160).map((f,i)=>'<button data-choice="'+i+'" title="'+esc(f.name)+'">'+icon('FileBox')+'<span class="ellip">'+esc(f.name)+'</span></button>').join('')+'</div>'
  modal('文件信息',data+extra+actions(allowED()?button('viewED','用 eDrawings 查看','ExternalLink'):'',
    ready()?button('exportHere','导出 GLB','Download'):'',button('otherFile','打开模型','FolderOpen')))
  if(allowED())setClick('viewED',()=>openED())
  if(ready())setClick('exportHere',exportModel)
  setClick('otherFile',choose)
  for(const b of $('dialogContent').querySelectorAll('[data-choice]'))b.onclick=()=>loadFiles(files,others[+b.dataset.choice])
}
function setQuality(q){
  quality=q
  storage.set('quality',q)
  viewer.quality=q
  viewer.resize()
}
function settings(){
  const option=(name,list,value,cmd)=>'<div class="settings-row"><strong>'+name+'</strong>'+segment(list,value,cmd)+'</div>'
  const isCAD=current&&CAD.includes(ext(current.name))
  modal('显示设置','<div class="options">'+
    option('界面主题',[['light','浅色'],['dark','深色']],dark?'dark':'light','theme')+
    option('背景网格',[['yes','显示'],['no','隐藏']],gridOn?'yes':'no','grid')+
    option('预览质量',[['fast','快速'],['balanced','均衡'],['fine','精细']],quality,'quality')+
    '</div>'+note('快速模式降低显示分辨率并关闭环境阴影。精细模式会增加 STEP、IGES 和 BREP 的曲面细分，解析耗时与内存占用也会增加。')+
    '<p class="source">显示设置立即生效。曲面细分在下次读取时应用。</p>'+
    actions(isCAD?button('reloadCAD','按当前质量重新加载','RefreshCw'):'',button('settingsDone','完成','Check')))
  for(const b of $('dialogContent').querySelectorAll('.seg button'))b.onclick=()=>{
    if(b.dataset.theme)setTheme(b.dataset.theme==='dark')
    if(b.dataset.grid)setGrid(b.dataset.grid==='yes')
    if(b.dataset.quality)setQuality(b.dataset.quality)
    for(const el of b.parentNode.children)el.classList.toggle('active',b===el)
  }
  if(isCAD)setClick('reloadCAD',()=>loadFiles(files,current))
  setClick('settingsDone',()=>$('dialog').close())
}
function help(){
  const shortcuts=[
    ['打开文件','Ctrl + O'],['视图方向','1 – 7'],['旋转 / 平移','R / T'],
    ['聚焦选中项 / 适应窗口','F'],['切换可见性 / 隔离','H / I'],
    ['剖切 / 爆炸 / 测距','S / X / M'],['保存截图','P'],['显示网格','G'],
    ['退出工具或取消选择','Esc'],['全部复位','Home']
  ]
  modal('使用帮助',`<h3>打开本地文件</h3>
    <p>拖入模型，或点击「打开模型」。装配体可同时选中引用的 SLDPRT 零件。${host?'Windows 版还会在装配体同级目录按文件名匹配零件。':''}</p>
    <h3>浏览与检查</h3>
    <p>左键旋转，右键或中键平移，滚轮缩放。触屏上单指旋转，双指平移或捏合。点击选择部件，双击聚焦。点击方位立方体切换方向。</p>
    <p>包围盒和测距均由三角网格估算。测距靠近顶点时吸附，仅供预览。爆炸视图可沿轴向或径向展开，剖切面用于辅助观察。</p>
    <h3>格式与限制</h3>
    <p>STEP / STP / P21、IGES / IGS、BREP / BRP 支持本地曲面细分。STL 和 OBJ 默认按毫米。GLB 读取未压缩的内嵌静态网格和底色。</p>
    <p>SLDPRT 和 SLDASM 读取保存时的显示网格。缺少网格时尝试显示缩略图，SLDDRW 显示内嵌二维图页。需要完整数据时可另存为 STEP，或在 Windows 版通过本机 eDrawings 查看。</p>
    <details><summary>快捷键</summary>${shortcuts.map(pair=>row(...pair)).join('')}</details>
    <p class="source">3D Look · v1.0.0<br>模型在本机内存处理，不上传文件，不写回源文件。仅在本机记录显示偏好。</p>
    <details id="licenses"><summary>第三方组件及许可</summary><pre id="licenseText"></pre></details>`+
    actions(button('tryDemo','打开内置示例','Boxes')))
  $('licenses').ontoggle=()=>{if($('licenseText'))$('licenseText').textContent=$('notices').textContent}
  setClick('tryDemo',demo)
}
function full(){
  if(host||android){
    presenting=!presenting
    if(android)android.fullscreen(presenting)
    else host.postMessage('fullscreen')
    $('fullscreen').innerHTML=icon(presenting?'Minimize':'Maximize')
    return
  }
  if(document.fullscreenElement)document.exitFullscreen()
  else if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>notify('当前浏览器不允许全屏预览。'))
  else notify('当前环境不支持全屏。')
}
function fileMenu(anchor,more=false){
  const options=[
    ['打开模型…','FolderOpen',choose,'Ctrl O'],
    ['内置示例','Boxes',demo],
    ['文件信息','Info',fileInfo,null,false,!doc],
    null,
    ['保存截图','Camera',snapshot,'P',false,!ready()],
    ['导出轻量 GLB','Download',exportModel,null,false,!ready()]
  ]
  if(allowED())options.push(['用 eDrawings 查看','ExternalLink',()=>openED()])
  if(more)options.push(null,[dark?'浅色模式':'深色模式',dark?'Sun':'Moon',()=>setTheme(!dark)],['显示设置','Settings2',settings],['全屏预览','Maximize',full],['使用帮助','CircleHelp',help])
  menu(anchor,options,more)
}
function bind(){
  bindWidgets()
  tree=new Tree({select,visibility,focus:fitting})
  paper=new Paper()
  setClick('open',choose)
  setClick('fileMore',()=>fileMenu($('fileMore')))
  setClick('mobileMore',()=>fileMenu($('mobileMore'),true))
  setClick('cancel',()=>{cancelLoad();if(!doc)demo()})
  setClick('filename',fileInfo)
  setClick('warning',fileInfo)
  setClick('edraw',()=>openED())
  setClick('theme',()=>setTheme(!dark))
  setClick('settings',settings)
  setClick('help',help)
  setClick('fullscreen',full)
  document.onfullscreenchange=()=>$('fullscreen').innerHTML=icon(document.fullscreenElement?'Minimize':'Maximize')
  setClick('snapshot',snapshot)
  setClick('openPanel',()=>togglePanel(true))
  setClick('closePanel',()=>togglePanel(false))
  setClick('drawerMask',()=>togglePanel(false))
  compact.addEventListener('change',()=>document.body.classList.remove('drawer'))
  setClick('infoHeader',()=>{
    $('infoBody').hidden=!$('infoBody').hidden
    $('infoHeader').setAttribute('aria-expanded',String(!$('infoBody').hidden))
  })
  setClick('grid',()=>setGrid(!gridOn))
  setClick('style',()=>menu($('style'),modeList.map(([id,text,ic])=>[text,ic,()=>setMode(id),null,viewer.mode===id])))
  setClick('view',()=>menu($('view'),viewList.map(([id,label],i)=>[label,id==='iso'?'Box':'Square',()=>viewer.fit(id),i+1]),true))
  $('cube').onclick=e=>{const k=e.target.closest('[data-view]')?.dataset.view;if(k)viewer.fit(k)}
  setClick('focusPart',()=>fitting(selectedIds()))
  setClick('hidePart',switchVisible)
  setClick('isolatePart',isolate)
  setClick('clearSelection',()=>select(null))
  setClick('showAll',showAll)
  setClick('plus',()=>zoom(.8))
  setClick('minus',()=>zoom(1.25))
  for(const id of ['percent','fit'])setClick(id,()=>fitting())
  for(const id of ['orbit','pan'])setClick(id,()=>navigation(id))
  for(const id of ['section','explode','measure'])setClick(id,()=>startTool(id))
  setClick('reset',reset)
  document.addEventListener('keydown',e=>{
    if($('dialog').open)return
    const k=e.key.toLowerCase()
    if(k==='escape'){
      if(isBusy()||worker){cancelLoad();if(!doc)demo()}
      else if(document.body.classList.contains('drawer'))togglePanel(false)
      else if(document.activeElement===$('filter'))$('filter').blur()
      else if(tool)endTool()
      else if(selection)select(null)
      else if(presenting)full()
      return
    }
    if(isBusy())return
    if((e.ctrlKey||e.metaKey)&&k==='o'){e.preventDefault();choose();return}
    if(e.ctrlKey||e.altKey||e.metaKey||e.target.type==='search')return
    if(k==='f11'&&host){e.preventDefault();full();return}
    if(k==='?'||k==='f1'){e.preventDefault();help();return}
    if(k==='tab'&&(e.target===$('canvas')||e.target===document.body)){e.preventDefault();togglePanel();return}
    if(k==='+'||k==='='){zoom(.8);return}
    if(k==='-'){zoom(1.25);return}
    if(k==='home'){reset();return}
    if(k==='f'){fitting(selection?selectedIds():null);return}
    if(!ready())return
    if(/^[1-7]$/.test(k))viewer.fit(viewList[Number(k)-1][0])
    const shortcut={g:()=>setGrid(!gridOn),p:snapshot,r:()=>navigation('orbit'),t:()=>navigation('pan'),
      h:switchVisible,i:isolate,s:()=>startTool('section'),x:()=>startTool('explode'),m:()=>startTool('measure')}
    if(Object.hasOwn(shortcut,k)&&!e.repeat){e.preventDefault();shortcut[k]()}
  })
  if(android)window.lookBack=()=>{
    if($('dialog').open){$('dialog').close();return true}
    if(!$('menu').hidden){closeMenu();return true}
    if(worker||tool||selection||presenting||document.body.classList.contains('drawer')){
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))
      return true
    }
    return false
  }
  const picker=$('picker')
  if(!small())picker.accept=FORMATS.map(s=>'.'+s).join(',')
  picker.onchange=()=>{const list=[...picker.files];picker.value='';loadFiles(list)}
  let dropTimer
  window.ondragover=e=>{
    e.preventDefault()
    if(!e.dataTransfer.types.includes('Files')||$('dialog').open)return
    e.dataTransfer.dropEffect='copy'
    $('dropping').hidden=false
    clearTimeout(dropTimer)
    dropTimer=setTimeout(()=>$('dropping').hidden=true,300)
  }
  window.ondrop=e=>{
    e.preventDefault()
    $('dropping').hidden=true
    if($('dialog').open)return
    const list=[...e.dataTransfer.files]
    if(host?.postMessageWithAdditionalObjects&&list.length){
      try{host.postMessageWithAdditionalObjects('drop',list);return}catch{}
    }
    loadFiles(list)
  }
}
function init(){
  try{
    bind()
    viewer=new Viewer($('canvas'),{pick:onPick,frame:onFrame,error:notify})
    setQuality(quality)
    setTheme(dark)
    setGrid(gridOn)
    if(innerHeight<590)$('infoHeader').click()
    if(host){
      host.addEventListener('message',({data})=>{
        if(data.type==='init'){
          hasED=!!data.edrawings
          if(!data.hasFiles)demo()
        }
        if(data.type==='files')loadFiles(data.files)
        if(data.type==='error'){if(!doc)demo();notify(data.message)}
        if(data.type==='fullscreen'){presenting=data.on;$('fullscreen').innerHTML=icon(presenting?'Minimize':'Maximize')}
      })
      host.postMessage('ready')
    }else demo()
  }catch(e){
    console.error(e)
    modal('无法启动三维预览',note('请确认当前设备支持 WebGL 2，浏览器或 WebView2 硬件加速可用。',true)+'<p>'+esc(e.message)+'</p>')
  }
}
init()
