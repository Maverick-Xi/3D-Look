import {t,bi,english,setLocale,bindLabels,demoName} from './i18n.js'
import {turn} from './navigation.js'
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
let presenting=false,face=null
const staticLabels=bindLabels()
let controls=storage.get('controls','solidworks')==='classic'?'classic':'solidworks'
const isSW=()=>controls==='solidworks'
const primary=()=>isSW()?'select':'orbit'
const touch=matchMedia('(pointer:coarse)')
let wheelIn=storage.get('wheelIn',isSW()?'down':'up')
const displayName=f=>f?.isDemo?demoName(f.name):f?.name
const selectionLabel=()=>selection?.multi?
  bi('已选 '+selection.ids.length+' 个零件',selection.ids.length+' parts selected'):selection?.label||''
const firstLanguage=storage.get('language',/^zh\b/i.test(navigator.language)?'zh':'en')
setLocale(firstLanguage)
staticLabels()
const ready=()=>!!doc&&!!viewer?.items.length&&!paper.urls
const selectedIds=()=>selection?.ids||[]
const isBusy=()=>!$('loading').hidden
const isPaper=()=>!!paper.urls
const modeList=[
 ['solid','实体着色','Box'],['edges','着色带边线','Cuboid'],['wire','三角线框','Triangle'],['xray','半透明','Blend']
]
const viewList=[['front','前视图'],['rear','后视图'],['left','左视图'],['right','右视图'],['top','俯视图'],['bottom','仰视图'],['iso','等轴测']]
const actions=(...values)=>'<div class="actions">'+values.join('')+'</div>'
const note=(s,warn=false)=>'<div class="note '+(warn?'warn':'')+'">'+esc(t(s))+'</div>'
const localized=n=>n.toLocaleString(english?'en-US':'zh-CN')
const setClick=(id,f)=>{$(id).onclick=f}
const setHidden=(id,v)=>$(id).toggleAttribute('hidden',!!v)
function setTheme(value){
  dark=!!value
  document.documentElement.classList.toggle('dark',dark)
  $('theme').innerHTML=icon(dark?'Sun':'Moon')
  $('theme').title=t(dark?'切换浅色模式':'切换深色模式')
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
  modal('无法打开模型','<h3>'+esc(file?.name||t('文件读取失败'))+'</h3>'+note(e.message,true)+
    (doc?'<p class="source">'+bi('已保留上一个模型。','Your previous model is still open.')+'</p>':'')+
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
    $('progress').textContent=t('正在读取本地文件')
    $('progressFile').textContent=file.name+' · '+sizeOf(file.size)
    timer=setTimeout(()=>{if(task===id)setHidden('loading',false)},140)
    const error=e=>{if(task!==id)return;cancelLoad();showError(e,file)}
    worker.onerror=e=>{e.preventDefault();error(Error('本地解析线程未能启动。请使用新版 Edge、Chrome 或 Windows 版。'))}
    worker.onmessageerror=()=>error(Error('模型传输失败，可能超出当前设备的可用内存。'))
    worker.onmessage=({data})=>{
      if(task!==id)return
      if(data.progress){$('progress').textContent=t(data.progress);return}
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
function updateFileTitle(){
  const name=displayName(current)
  $('fileTitle').textContent=name
  $('filename').title=name+' · '+t('查看文件信息')
  document.title=name+' — 3D Look'
  const n=doc.missing?.length
  $('warning').hidden=!n
  if(n){
    const message=bi('缺少 '+n+' 项引用',n+' missing reference'+(n===1?'':'s'))
    $('warning').querySelector('span').textContent=message
    $('warning').title=message+' · '+t('查看文件详情')
  }
}
function updateHints(){
  const sw=isSW()
  const hint=sw?
    [bi('左键选择','Select'),bi('中键旋转','Middle drag to rotate'),bi('Ctrl + 中键平移','Ctrl + middle drag to pan'),t('滚轮缩放')]:
    ['左键旋转','右键平移','滚轮缩放','双击聚焦'].map(t)
  const icons=sw?['MousePointer2','Rotate3d','Hand','Mouse']:['MousePointer2','Hand','Mouse','Focus']
  $('inputHints').innerHTML=hint.map((h,i)=>'<span>'+icon(icons[i])+esc(h)+'</span>').join('')
  $('focusPart').title=sw?t('聚焦'):bi('聚焦 (F)','Zoom to selection (F)')
  $('canvas').setAttribute('aria-label',hint.join(' · '))
}
function applyControls(mode,remember=true){
  controls=mode
  if(remember){
    storage.set('controls',controls)
    wheelIn=isSW()?'down':'up'
    storage.set('wheelIn',wheelIn)
  }
  viewer.controls=controls
  viewer.wheelIn=paper.wheelIn=wheelIn
  if(viewer.nav!=='measure')viewer.nav=primary()
  viewer.pivot=viewer.lastClick=null
  $('pivot').hidden=true
  document.body.classList.toggle('sw',isSW())
  updateHints()
  refreshTools()
}
function language(value,remember=true){
  setLocale(value)
  if(remember)storage.set('language',value)
  closeMenu()
  staticLabels()
  $('language').querySelector('span').textContent=bi('EN','中文')
  $('language').title=bi('Switch to English','切换到简体中文')
  $('language').setAttribute('aria-label',$('language').title)
  $('language').lang=bi('en','zh-CN')
  $('theme').title=t(dark?'切换浅色模式':'切换深色模式')
  $('toast').hidden=true
  host?.postMessage('language/'+(english?'en':'zh'))
  android?.language?.(english)
  updateHints()
  if(!doc)return
  updateFileTitle()
  if(isPaper())paper.relabel()
  else{
    tree.relabel()
    tree.render()
    setMode(viewer.mode)
    if(tool)drawTool(tool,true)
    viewer.invalidate()
  }
  refreshSelection()
  modelInfo()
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
  selection=null;solo=null;tool='';points=[];section=null;face=null
  $('pivot').hidden=true
  updateFileTitle()
  $('demoBadge').hidden=!doc.isDemo
  $('snapshot').disabled=isPaper()
  $('explode').disabled=viewer.items.length<2
  if(next.fromSibling&&!doc.missing?.length)notify('已使用引用零件补充装配，请核对显示配置。')
  if(next.assumed)notify(next.format+bi(' 不含统一的单位标记，按毫米预览。',' has no standard unit. Assuming millimetres.'))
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
  const pivot=viewer.pivot
  $('pivot').hidden=!pivot
  if(pivot){
    const [x,y]=viewer.project(pivot.point)
    $('pivot').style.left=x+'px'
    $('pivot').style.top=y+'px'
  }
  const ratio=viewer.fitSpan/viewer.span
  $('percent').textContent=Math.round(100*ratio)+'%'
  const shadow=$('shadow'), v=viewer
  shadow.hidden=!!(v.section||v.explosion||v.mode==='wire'||v.mode==='xray'||ratio>=1.9||v.items.every(it=>!it.mesh.visible))
  if(!shadow.hidden){
    const [x,y]=v.project(new Vector3())
    const half=Math.min(v.h*.37,v.w*.4)*ratio
    shadow.style.opacity=String(Math.min(1,Math.max(0,(1.9-ratio)/.6)))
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
    html+=row('三角面数',localized(doc.triangles))+'<div class="data sizeLabel">'+t('包围盒估算')+(doc.assumed?bi(' (假定 mm)',' (assumed mm)'):' (mm)')+'</div>'+dims(v)
  }else html+=row('预览类型',t('内嵌二维图'))+row('预览页数',doc.sheets.length)
  $('infoBody').innerHTML=html
  status()
}
function status(){
  if(!doc)return
  const sep='<i class="divider"></i>'
  if(isPaper()){
    $('status').innerHTML=bi('内嵌二维预览','2D preview')+sep+bi('拖动平移 · 滚轮或双指缩放','Drag to pan · Scroll or pinch to zoom')
    return
  }
  const n=viewer.items.length,shown=viewer.items.filter(i=>i.mesh.visible).length
  $('showAll').hidden=n===shown
  $('status').innerHTML=icon('Box')+(shown===n?n:shown+' / '+n)+bi(' 个零件',n===1?' part':' parts')+sep+
    '<span class="optional">'+bi('正交投影','Orthographic')+'</span><i class="divider optional"></i>'+(doc.assumed?bi('假定 mm','Assumed mm'):bi('毫米 mm','mm'))
}
function marquee(f){
  const box=$('marquee')
  box.hidden=!f
  if(!f)return
  box.classList.toggle('cross',f.x<f.x0)
  Object.assign(box.style,{left:Math.min(f.x,f.x0)+'px',top:Math.min(f.y,f.y0)+'px',
    width:Math.abs(f.x-f.x0)+'px',height:Math.abs(f.y-f.y0)+'px'})
}
function selectItems(ids,add=false){
  const next=new Set(add?selectedIds():[])
  for(const id of ids){
    if(add&&next.has(id))next.delete(id)
    else next.add(id)
  }
  const list=[...next]
  select(list.length>1?{ids:list,multi:true}:tree.leaves[list[0]]||null)
}
function select(n,reveal=false,add=false){
  if(!ready())return
  if(tool==='measure')endTool()
  if(add&&n)return selectItems(n.ids,true)
  face=null
  selection=n
  viewer.highlight(selectedIds())
  tree.setSelected(n,reveal)
  refreshSelection()
}
function onPick(hit,add=false){
  if(!ready())return
  if(tool==='measure'){
    if(!hit){notify('请点击模型表面。');return}
    if(points.length===2)points=[]
    points.push(hit)
    renderMeasurement()
    return
  }
  const node=hit?tree.leaves[hit.id]:null
  if(add&&!node)return
  select(!isSW()&&!add&&selection===node?null:node,true,add)
  if(hit&&selectedIds().includes(hit.id))face=hit
}
function refreshSelection(){
  $('selection').hidden=!selection
  $('selectedName').textContent=selectionLabel()
  $('selectedName').title=selectionLabel()
  $('isolatePart').title=solo&&solo.node===selection?t('退出隔离')+' (I)':t('只显示选中项 (I)')
  if(selection){
    const hidden=selectedIds().every(i=>!viewer.items[i].mesh.visible)
    $('hidePart').innerHTML=icon(hidden?'Eye':'EyeOff')
    $('hidePart').title=t(hidden?'显示 (H)':'隐藏 (H)')
    $('hidePart').setAttribute('aria-label',t(hidden?'显示':'隐藏'))
    $('isolatePart').disabled=selectedIds().length===viewer.items.length
    $('focusPart').disabled=hidden
  }
  status()
}
function visibility(ids,visible){
  if(!ready())return
  if(tool==='measure')endTool()
  if(!visible&&viewer.pivot&&ids.includes(viewer.pivot.id))viewer.pivot=null
  if(!visible&&face&&ids.includes(face.id))face=null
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
  viewer.ambient.dirty=true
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
  $('style').innerHTML=icon(ic)+'<span>'+t(text)+'</span>'+icon('ChevronDown')
}
function reset(){
  if(isPaper()){paper.reset();return}
  if(!ready())return
  endTool()
  solo=null
  select(null)
  viewer.ambient.dirty=true
  for(const it of viewer.items)it.mesh.visible=!it.hidden
  if(viewer.items.every(it=>!it.mesh.visible))for(const it of viewer.items)it.mesh.visible=true
  tree.render()
  viewer.nav=primary()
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
  const nav=viewer.nav==='select'&&touch.matches?'orbit':viewer.nav
  $('select').hidden=!isSW()||touch.matches
  $('canvas').classList.toggle('selecting',nav==='select')
  for(const id of ['select','orbit','pan','measure','section','explode']){
    const active=tool===id||(!isMeasuring&&nav===id)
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
  if(tool==='measure')viewer.nav=primary()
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
  drawTool(next)
}
function drawTool(next,refresh=false){
  const el=$('opPanel')
  const end='<button class="icon" id="end" title="'+t('退出 (Esc)')+'" aria-label="'+t('退出')+'">'+icon('X')+'</button>'
  const slider=(value)=>`<input type="range" id="adjust" min="0" max="100" value="${value}" aria-label="${t(next==='section'?'剖切位置':'爆炸程度')}"><output id="amount">${value}%</output>`
  if(next==='section'){
    if(!refresh)section={axis:'x',flip:false,ratio:.5}
    el.innerHTML='<span class="opTitle">'+t('剖切')+'</span>'+segment([['x','X'],['y','Y'],['z','Z']],section.axis,'axis')+
      slider(Math.round(section.ratio*100))+'<button class="icon" id="flip" aria-label="'+t('反向剖切')+'" title="'+t('反向剖切')+'">'+icon('ArrowLeftRight')+'</button>'+end
    $('flip').classList.toggle('active',section.flip);$('flip').setAttribute('aria-pressed',String(section.flip))
    const update=()=>{viewer.setSection(section);viewer.moving()}
    for(const a of el.querySelectorAll('[data-axis]'))a.onclick=()=>{
      section.axis=a.dataset.axis
      for(const b of el.querySelectorAll('[data-axis]')){
        b.classList.toggle('active',b===a)
        b.setAttribute('aria-pressed',String(b===a))
      }
      update()
    }
    setClick('flip',()=>{section.flip=!section.flip;$('flip').classList.toggle('active',section.flip);$('flip').setAttribute('aria-pressed',String(section.flip));update()})
    $('adjust').oninput=e=>{section.ratio=+e.target.value/100;$('amount').textContent=e.target.value+'%';update()}
    if(!refresh)update()
  }
  if(next==='explode'){
    el.innerHTML='<span class="opTitle">'+t('爆炸')+'</span>'+segment([['radial','径向'],['x','X'],['y','Y'],['z','Z']],viewer.explodeAxis,'spread')+slider(refresh?Math.round(viewer.explosion*100):35)+end
    for(const b of el.querySelectorAll('[data-spread]'))b.onclick=()=>{
      viewer.offsets(b.dataset.spread)
      viewer.explode(+$('adjust').value/100)
      for(const a of el.querySelectorAll('[data-spread]')){
        a.classList.toggle('active',a===b)
        a.setAttribute('aria-pressed',String(a===b))
      }
    }
    $('adjust').oninput=e=>{$('amount').textContent=e.target.value+'%';viewer.explode(+e.target.value/100)}
    if(!refresh)viewer.explode(.35)
  }
  if(next==='measure'){
    viewer.nav='measure'
    el.innerHTML='<span id="measureHint" class="optext"></span><button class="icon" title="'+t('重新测量')+'" id="clearPoints" aria-label="'+t('重新测量')+'">'+icon('RotateCcw')+'</button>'+end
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
    $('measureHint').textContent=t(points.length?'已选起点，请点击终点':'点选模型表面两点，靠近顶点时吸附')
    return
  }
  const d=points[0].point.distanceTo(points[1].point)
  const label=$('measureValue')
  label.style.left=(coords[0][0]+coords[1][0])/2+'px'
  label.style.top=(coords[0][1]+coords[1][1])/2+'px'
  label.textContent='≈ '+mm(d)+' mm'
  $('measureHint').textContent=bi('网格估算 ','Approx. ')+mm(d)+' mm'+(doc.assumed?bi('（假定单位）',' (assumed)'):'')+bi(' · 再点重测',' · Pick again to restart')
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
  try{download(await viewer.snapshot(),titleOf(displayName(current))+bi('-视图.png','-view.png'))}
  catch{notify('截图失败，请重试。')}
}
function exportModel(){
  if(!ready())return
  const text='仅导出当前可见的三角网格、位置与颜色。会保留爆炸位置，剖切效果和测距标记不写入文件。'
  modal('导出轻量 GLB','<p>'+t(text)+'</p>'+note('适合传到手机离线查看。导出的网格无法还原实体特征，不能作为加工依据。')+
    actions(button('saveGLB','保存 GLB','Download')))
  setClick('saveGLB',()=>{
    try{
      const blob=viewer.glb()
      download(blob,titleOf(displayName(current))+bi('-预览.glb','-preview.glb'))
      $('dialog').close()
    }catch(e){$('dialog').close();notify(e.message)}
  })
}
function fileInfo(){
  if(!doc)return
  const data=row('文件名',displayName(current))+row('格式',doc.format)+row('大小',sizeOf(current.size))+
    (ready()?row('三角面数',localized(doc.triangles))+row('零件或实体',viewer.items.length):row('内嵌图页',doc.sheets.length))+
    (doc.config?row('装配配置',doc.config):'')
  let extra=''
  if(SW.includes(ext(current.name))){
    extra+=note(isPaper()?'显示源文件内嵌的二维位图，清晰度和页数由保存时的内容决定。': '显示保存时的三角网格。不同的配置、隐藏状态和外观可能与 SolidWorks 重建结果不同。')
    if(!isPaper()&&doc.colorParts!=null){
      extra+=row(bi('有颜色记录的零件或实体','Parts with colour data'),doc.colorParts+' / '+viewer.items.length)
      if(viewer.canCompareColors){
        extra+='<div class="settings-row"><strong>'+bi('颜色来源','Colours')+'</strong>'+
          segment([['saved',bi('保存的外观','Appearance')],['part',bi('零件底色','Part base')]],viewer.baseColors?'part':'saved','paint')+'</div>'+
          '<p class="source">'+bi('有底色的零件可以暂时忽略面色和装配体配色。截图与 GLB 按当前选择导出。','Part base hides face and assembly overrides where a base colour is available. PNG and GLB exports use your selection.')+'</p>'
      }
      if(doc.colorParts<viewer.items.length)extra+=note(doc.format==='SLDASM'?
        bi('部分零件没有可读的颜色，已用默认色显示。可同时选择装配和配套的 SLDPRT 再打开。','Parts without readable colours use the default shade. Try opening the assembly with its SLDPRT files.'):
        bi('未读到完整的外观颜色，缺失的部分使用默认色。','Missing appearance colours are shown in the default shade.'),true)
    }
    if(doc.fromSibling)extra+=note(bi('有 '+doc.fromSibling+' 个实例从配套零件或内部引用中补充，建议核对零件配置。','Instances loaded from part references: '+doc.fromSibling+'. Check the part configuration.'),true)
    if(doc.missing?.length)extra+=note(bi('缺少显示数据，以下引用未显示。可同时选择装配和零件文件重新加载。','Missing display data. Open the assembly and its parts together. Missing references: ')+doc.missing.slice(0,30).map(n=>n==='未知引用'?bi(n,'Unknown reference'):n).join(bi('、',', '))+(doc.missing.length>30?'…':''),true)
  }else if(doc.isDemo)extra+=note('内置装配示例，省略前盖以便观察传动结构。仅用于演示浏览操作。')
  else if(doc.format==='GLB')extra+=note('仅预览内嵌静态三角网格和底色。')
  if(doc.assumed)extra+=note('网格未声明单位，包围盒与测距均按毫米估算。',true)
  if(doc.note)extra+=note(doc.note)
  if(doc.quality)extra+=row('解析精度',t(({fast:'快速',balanced:'均衡',fine:'精细'})[doc.quality]))
  const others=files.filter(f=>!f.sibling&&f!==current&&FORMATS.includes(ext(f.name)))
  if(others.length)extra+='<h3>'+bi('本次选择的其他文件','Other files in this selection')+'</h3><div class="choices">'+others.slice(0,160).map((f,i)=>'<button data-choice="'+i+'" title="'+esc(f.name)+'">'+icon('FileBox')+'<span class="ellip">'+esc(f.name)+'</span></button>').join('')+'</div>'
  modal('文件信息',data+extra+actions(allowED()?button('viewED','用 eDrawings 查看','ExternalLink'):'',
    ready()?button('exportHere','导出 GLB','Download'):'',button('otherFile','打开模型','FolderOpen')))
  for(const b of $('dialogContent').querySelectorAll('[data-paint]'))b.onclick=()=>{
    viewer.useBaseColors(b.dataset.paint==='part')
    selectOption(b)
  }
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
function selectOption(button){
  for(const el of button.parentNode.children){
    el.classList.toggle('active',button===el)
    el.setAttribute('aria-pressed',String(button===el))
  }
}
function settings(){
  const option=(name,list,value,cmd)=>'<div class="settings-row"><strong>'+t(name)+'</strong>'+segment(list,value,cmd)+'</div>'
  const isCAD=current&&CAD.includes(ext(current.name))
  modal('显示设置','<div class="options">'+
    option('界面语言',[['zh','简体中文'],['en','English']],english?'en':'zh','lang')+
    option('鼠标操作',[['solidworks','SOLIDWORKS'],['classic','经典']],controls,'controls')+
    option('滚轮放大方向',[['down','向下'],['up','向上']],wheelIn,'wheel')+
    option('界面主题',[['light','浅色'],['dark','深色']],dark?'dark':'light','theme')+
    option('背景网格',[['yes','显示'],['no','隐藏']],gridOn?'yes':'no','grid')+
    option('预览质量',[['fast','快速'],['balanced','均衡'],['fine','精细']],quality,'quality')+
    '</div>'+note(isSW()?bi('中键旋转，Ctrl + 中键平移，Shift + 中键缩放。左键选择或框选，右键打开快捷菜单。','Middle drag rotates. Hold Ctrl to pan or Shift to zoom. Left drag selects parts. Right-click for actions.'):
      bi('左键旋转，右键或中键平移，双击零件聚焦。','Left drag rotates. Right or middle drag pans. Double-click a part to focus.'))+
    '<p class="source">'+bi('均衡和精细模式在放大停稳后自动提高清晰度。更改曲面细分精度后，请重新加载 STEP 等文件。SolidWorks 使用文件内已有网格。快速模式降低分辨率并关闭环境阴影。',
      'Balanced and Fine sharpen close-ups once you stop moving. Reload STEP and other CAD files to change tessellation. SolidWorks uses saved meshes. Fast reduces resolution and disables ambient shadows.')+'</p>'+
    actions(isCAD?button('reloadCAD','按当前质量重新加载','RefreshCw'):'',button('settingsDone','完成','Check')))
  for(const b of $('dialogContent').querySelectorAll('.seg button'))b.onclick=()=>{
    if(b.dataset.lang){language(b.dataset.lang);settings();return}
    if(b.dataset.controls&&b.dataset.controls!==controls){applyControls(b.dataset.controls);settings();return}
    if(b.dataset.wheel){
      wheelIn=b.dataset.wheel
      storage.set('wheelIn',wheelIn)
      viewer.wheelIn=paper.wheelIn=wheelIn
    }
    if(b.dataset.theme)setTheme(b.dataset.theme==='dark')
    if(b.dataset.grid)setGrid(b.dataset.grid==='yes')
    if(b.dataset.quality)setQuality(b.dataset.quality)
    selectOption(b)
  }
  if(isCAD)setClick('reloadCAD',()=>loadFiles(files,current))
  setClick('settingsDone',()=>$('dialog').close())
}
function help(){
  const shortcuts=[
    [bi('打开文件','Open file'),'Ctrl + O'],[bi('标准视图','Standard views'),isSW()?'Space · 1–7':'1–7'],
    ...(isSW()?[[bi('正视于所选面','Normal to picked face'),'Ctrl + 8 / 8'],
      [bi('隐藏 / 显示光标下零件','Hide / show under pointer'),'Tab / Shift + Tab'],
      [bi('旋转 / 平移视图','Rotate / pan view'),'← ↑ ↓ → / Ctrl + ← ↑ ↓ →'],
      [bi('绕视线滚转','Roll view'),bi('Alt + 中键 / ← →','Alt + middle drag / ← →')],
      [bi('缩小 / 放大','Zoom out / in'),'Z / Shift + Z']]:[]),
    [bi('旋转 / 平移工具','Rotate / pan tool'),'R / T'],
    [isSW()?t('适应窗口'):bi('聚焦选中项 / 适应窗口','Focus selection / fit'),'F'],
    [bi('切换可见性 / 隔离','Visibility / isolate'),'H / I'],
    [bi('剖切 / 爆炸 / 测距','Section / explode / measure'),'S / X / M'],
    [t('保存截图'),'P'],[t('背景网格'),'G'],
    [bi('退出工具或取消选择','Exit tool or clear selection'),'Esc'],[t('复位'),'Home']
  ]
  const nav=isSW()?bi(
    '按住中键旋转，Ctrl + 中键平移，Shift + 中键上下拖动缩放。中键单击表面设置旋转中心，双击中键适应窗口。左键选择，Ctrl 点选多个零件。向右框选完全包含的零件，向左框选碰到的零件。右键打开快捷菜单。点击左下角坐标轴正视，再次点击翻转。',
    'Middle drag rotates. Hold Ctrl to pan or Shift to zoom. Middle-click a point to pivot there. Double middle-click fits the model. Ctrl-click to select multiple parts. Drag right to select enclosed parts, left to include crossing parts. Right-click for actions. Click an axis at the lower left to align the view. Click again to reverse it.'):
    bi('左键旋转，右键或中键平移，滚轮缩放。单击选择零件，双击聚焦。','Left drag rotates. Right or middle drag pans. Scroll to zoom. Click a part to select it, double-click to focus.')
  modal('使用帮助','<h3>'+bi('打开本地文件','Open a local file')+'</h3><p>'+
    bi('拖入模型，或点击「打开模型」。可同时选择装配和引用的 SLDPRT 零件。','Drop a model here or choose Open model. You can select an assembly and its SLDPRT references together.')+
    (host?bi('Windows 版还会在装配体同级目录按文件名匹配零件。',' Windows also checks the assembly folder for matching parts.'):'')+'</p>'+
    '<h3>'+bi('浏览与检查','Navigation and inspection')+'</h3><p>'+nav+'</p><p>'+
    bi('触屏上单指旋转，双指平移或捏合。点击方位立方体切换方向。包围盒和测距由网格估算，靠近顶点时吸附，仅供参考。',
       'On touchscreens, drag to rotate and use two fingers to pan or pinch. Tap the cube for standard views. Bounds and measurements are mesh estimates. Nearby vertices snap.')+'</p>'+
    (isSW()?'<p>'+bi('正视于以点选三角面的法线为准。浏览器可能占用 Ctrl + 数字，可直接按 1–8。',
      'Normal to uses the selected triangle normal. If your browser reserves Ctrl + number, use 1–8 instead.')+'</p>':'')+
    '<h3>'+bi('格式与限制','Formats and limitations')+'</h3><p>'+
    bi('STEP / STP / P21、IGES / IGS、BREP / BRP 支持本地曲面细分。STL 和 OBJ 默认按毫米。GLB 读取未压缩的内嵌静态网格和底色。',
       'STEP, STP, P21, IGES, IGS, BREP and BRP use local tessellation. STL and OBJ assume millimetres. GLB supports uncompressed static meshes and base colours.')+'</p><p>'+
    bi('SLDPRT 和 SLDASM 读取已保存的显示网格。缺少网格时尝试显示缩略图。SLDDRW 显示内嵌二维图页。需要完整几何时请导出 STEP。',
       'SLDPRT and SLDASM use the saved display mesh or an embedded thumbnail. SLDDRW shows embedded 2D sheets. Export a self-contained STEP for missing geometry.')+'</p>'+
    '<details><summary>'+bi('快捷键','Keyboard shortcuts')+'</summary>'+shortcuts.map(pair=>row(...pair)).join('')+'</details>'+
    '<p class="source">3D Look · v1.1.2<br>'+bi('本地解析，不上传文件，不写回源文件。仅在本机记录偏好。','Files stay on your device. Original files remain unchanged. Preferences are stored locally.')+'</p>'+
    '<details id="licenses"><summary>'+bi('第三方组件及许可','Third-party notices and licences')+'</summary><pre id="licenseText"></pre></details>'+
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
const repository='https://github.com/Maverick-Xi/3D-Look'
function openRepository(){
  // Only this explicit action leaves the offline viewer. Hosts accept no URL from script.
  if(host)host.postMessage('openRepository')
  else if(android)android.openRepository()
  else window.open(repository,'_blank','noopener,noreferrer')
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
  options.push(null,['支持作者','Heart',openRepository,{external:'GitHub',url:repository}])
  menu(anchor,options,more)
}
function normalTo(){
  if(!face?.normal){notify('请先在模型表面单击要正视的面。');return}
  viewer.normalTo(face.normal)
}
function viewMenu(){
  const options=viewList.map(([id,label],i)=>[label,id==='iso'?'Box':'Square',()=>viewer.fit(id),isSW()?'Ctrl + '+(i+1):i+1])
  if(isSW())options.push(null,['正视于','Scan',normalTo,'Ctrl + 8',false,!face?.normal])
  menu($('view'),options,true)
}
function contextMenu(hit,x,y,fromTree=false){
  if(!ready())return
  if(!fromTree&&hit){
    if(!selectedIds().includes(hit.id))select(tree.leaves[hit.id],true)
    face=hit
  }
  const options=[]
  if(selection){
    const shown=selectedIds().some(i=>viewer.items[i].mesh.visible)
    if(shown)options.push(['聚焦','Focus',()=>fitting(selectedIds())])
    if(face?.normal)options.push(['正视于','Scan',normalTo,'Ctrl + 8'])
    options.push([shown?'隐藏':'显示',shown?'EyeOff':'Eye',switchVisible,'H'])
    if(selectedIds().length<viewer.items.length)options.push([solo?.node===selection?'退出隔离':'隔离','Scan',isolate,'I'])
    options.push(null)
  }
  if(hit)options.push(['以此点旋转','Rotate3d',()=>{viewer.pivot=hit;viewer.invalidate()}])
  if(viewer.pivot)options.push(['清除旋转中心','X',()=>{viewer.pivot=null;viewer.invalidate()}])
  if(viewer.items.some(i=>!i.mesh.visible))options.push(['显示全部','Eye',showAll])
  options.push(['适应窗口','Scan',()=>fitting(),'F'],['标准视图','Box',viewMenu,'Space'],['复位','RotateCcw',reset,'Home'])
  menu(fromTree?$('tree'):$('canvas'),options,false,{x,y})
}
function swKey(e,k){
  if(!isSW()||!ready()||e.target.type==='search'||e.metaKey)return false
  if(e.altKey){
    if(e.ctrlKey||!['arrowleft','arrowright'].includes(k)||!$('menu').hidden)return false
    turn(viewer,0,0,(k==='arrowleft'?-1:1)*Math.PI/12)
    e.preventDefault()
    return true
  }
  if(/^[1-8]$/.test(k)){
    closeMenu()
    if(k==='8')normalTo()
    else viewer.fit(viewList[Number(k)-1][0])
  }else if(k===' '&&!e.ctrlKey){
    if(!e.repeat)viewMenu()
  }else if(k==='tab'&&!e.ctrlKey&&viewer.cursor&&$('menu').hidden&&
    (e.target===$('canvas')||e.target===document.body||$('canvas').matches(':hover'))){
    const hit=viewer.pick(...viewer.cursor,false,e.shiftKey)
    if(hit)visibility([hit.id],e.shiftKey)
  }else if(k==='z'&&!e.ctrlKey){
    viewer.zoom(e.shiftKey?.8:1.25)
  }else if(['arrowleft','arrowright','arrowup','arrowdown'].includes(k)&&e.target.type!=='range'&&$('menu').hidden){
    const dx=k==='arrowleft'?-1:k==='arrowright'?1:0
    const dy=k==='arrowup'?-1:k==='arrowdown'?1:0
    const angle=e.shiftKey?Math.PI/2:Math.PI/12
    if(e.ctrlKey)viewer.pan(dx*32,dy*32)
    else turn(viewer,-dx*angle,-dy*angle)
  }else return false
  e.preventDefault()
  return true
}
function bind(){
  bindWidgets()
  tree=new Tree({select,visibility,focus:fitting})
  paper=new Paper()
  tree.context=(x,y)=>contextMenu(null,x,y,true)
  setClick('language',()=>language(english?'zh':'en'))
  touch.addEventListener('change',refreshTools)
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
  setClick('view',viewMenu)
  $('cube').onclick=e=>{const k=e.target.closest('[data-view]')?.dataset.view;if(k)viewer.fit(k)}
  $('axis').onclick=e=>{
    const key=e.target.closest('[data-triad]')?.dataset.triad
    if(!key||!isSW()||!ready())return
    const i='XYZ'.indexOf(key)
    const axis=new Vector3().setComponent(i,1)
    if(e.shiftKey||e.altKey){
      turn(viewer,0,0,(e.ctrlKey?1:-1)*Math.PI/(e.shiftKey?2:12),axis)
    }else{
      const flipped=axis.dot(new Vector3(0,0,1).applyQuaternion(viewer.camera.quaternion))>.99999
      viewer.fit((flipped?['left','bottom','rear']:['right','top','front'])[i])
    }
  }
  setClick('focusPart',()=>fitting(selectedIds()))
  setClick('hidePart',switchVisible)
  setClick('isolatePart',isolate)
  setClick('clearSelection',()=>select(null))
  setClick('showAll',showAll)
  setClick('plus',()=>zoom(.8))
  setClick('minus',()=>zoom(1.25))
  for(const id of ['percent','fit'])setClick(id,()=>fitting())
  for(const id of ['select','orbit','pan'])setClick(id,()=>navigation(id))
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
      else if(viewer.pivot){viewer.pivot=null;viewer.invalidate()}
      else if(viewer.nav!==primary())navigation(primary())
      else if(presenting)full()
      return
    }
    if(isBusy())return
    if((e.ctrlKey||e.metaKey)&&k==='o'){e.preventDefault();choose();return}
    if(swKey(e,k))return
    if(e.ctrlKey||e.altKey||e.metaKey||e.target.type==='search')return
    if(k==='f11'&&host){e.preventDefault();full();return}
    if(k==='?'||k==='f1'){e.preventDefault();help();return}
    if(!isSW()&&k==='tab'&&(e.target===$('canvas')||e.target===document.body)){e.preventDefault();togglePanel();return}
    if(k==='+'||k==='='){zoom(.8);return}
    if(k==='-'){zoom(1.25);return}
    if(k==='home'){reset();return}
    if(k==='f'){fitting(!isSW()&&selection?selectedIds():null);return}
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
    viewer=new Viewer($('canvas'),{
      pick:onPick,frame:onFrame,error:notify,fit:()=>fitting(),marquee,window:selectItems,
      pivot:()=>viewer.invalidate(),context:contextMenu
    })
    applyControls(controls,false)
    language(firstLanguage,false)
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
    modal('无法启动三维预览',note('请确认当前设备支持 WebGL 2，浏览器或 WebView2 硬件加速可用。',true)+'<p>'+esc(t(e.message))+'</p>')
  }
}
init()
