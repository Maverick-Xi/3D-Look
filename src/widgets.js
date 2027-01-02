import {t,bi,demoName,generatedName,english} from './i18n.js'
import {Vector3} from 'three'
import {mm} from './formats.js'

export const $=id=>document.getElementById(id)
export const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const icon=i=>'<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><use href="#ic-'+i+'"/></svg>'
export const row=(k,v)=>'<div class="data"><span>'+escape(t(k))+'</span><b title="'+escape(v)+'">'+escape(v)+'</b></div>'
export const button=(id,name,ico)=>'<button class="action" id="'+id+'">'+(ico?icon(ico):'')+escape(t(name))+'</button>'
export const segment=(list,value,cmd)=>'<div class="seg">'+list.map(([id,text])=>'<button data-'+cmd+'="'+id+'" aria-pressed="'+(value===id)+'" class="'+(value===id?'active':'')+'">'+t(text)+'</button>').join('')+'</div>'
export const dims=v=>'<div class="dims">'+['x','y','z'].map(a=>'<span title="'+a.toUpperCase()+' '+mm(v[a])+' mm"><b class="'+a+'">'+a.toUpperCase()+'</b>'+mm(v[a])+'</span>').join('')+'</div>'
export function modal(title,html){
  closeMenu()
  $('dialogHead').textContent=t(title)
  $('dialogContent').innerHTML=html
  $('dialogContent').scrollTop=0
  if(!$('dialog').open)$('dialog').showModal()
}
let toastTimer,opened=null,contextual=false
export function notify(message,ms=2600){
  clearTimeout(toastTimer)
  $('toast').textContent=t(message)
  $('toast').hidden=false
  toastTimer=setTimeout(()=>$('toast').hidden=true,ms)
}
export function closeMenu(){
  if(opened)opened.setAttribute('aria-expanded','false')
  opened=null
  $('menu').hidden=true
}
export function menu(anchor,options,right=false,point=null){
  if(!point&&opened===anchor){closeMenu();return}
  closeMenu()
  opened=anchor
  contextual=!!point
  anchor.setAttribute('aria-expanded','true')
  const el=$('menu')
  el.innerHTML=options.map((o,i)=>{
    if(!o)return '<hr>'
    const [label,ic,,hint,checked,disabled]=o
    const title=hint?.external?' title="'+escape(hint.url)+'"':''
    const tail=checked?'<span class="tick">'+icon('Check')+'</span>':
      hint?.external?'<span class="destination" aria-hidden="true">'+escape(hint.external)+icon('ExternalLink')+'</span>':
      hint?'<kbd>'+escape(hint)+'</kbd>':''
    return `<button role="menuitem" data-item="${i}" class="${checked?'chosen':''}"${title}${disabled?' disabled':''}>${ic?icon(ic):''}${escape(t(label))}${tail}</button>`
  }).join('')
  el.onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    closeMenu()
    options[+b.dataset.item][2]()
  }
  el.hidden=false
  const r=anchor.getBoundingClientRect(), w=el.offsetWidth,h=el.offsetHeight
  el.style.left=Math.max(9,Math.min(innerWidth-w-9,point?point.x:right?r.right-w:r.left))+'px'
  el.style.top=Math.max(9,Math.min(innerHeight-h-9,point?point.y:r.bottom+7))+'px'
  el.scrollTop=0
}
export function bindWidgets(){
  $('closeDialog').onclick=()=>$('dialog').close()
  $('dialog').onclick=e=>{
    if(e.target!==$('dialog'))return
    const r=e.target.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close()
  }
  document.addEventListener('pointerdown',e=>{
    if(opened&&!$('menu').contains(e.target)&&(contextual||!opened.contains(e.target)))closeMenu()
  })
  document.addEventListener('keydown',e=>{
    if(!opened)return
    if(e.key==='Escape'){opened.focus();closeMenu();e.stopImmediatePropagation();return}
    if(!['ArrowDown','ArrowUp'].includes(e.key))return
    const list=[...$('menu').querySelectorAll('button:not(:disabled)')]
    const i=list.indexOf(document.activeElement)
    list[(i+(e.key==='ArrowDown'?1:-1)+list.length)%list.length]?.focus()
    e.preventDefault()
    e.stopImmediatePropagation()
  })
  window.addEventListener('resize',closeMenu)
}

const dirs=[
  ['front','前',[0,0,1],[1,0,0],[0,1,0]],
  ['rear','后',[0,0,-1],[-1,0,0],[0,1,0]],
  ['right','右',[1,0,0],[0,0,-1],[0,1,0]],
  ['left','左',[-1,0,0],[0,0,1],[0,1,0]],
  ['top','上',[0,1,0],[1,0,0],[0,0,-1]],
  ['bottom','下',[0,-1,0],[1,0,0],[0,0,1]]
]
const axes=[['X','#e0545f',[1,0,0]],['Y','#16aa77',[0,1,0]],['Z','#377ff4',[0,0,1]]]
let lastOrientation,lastEnglish
export function orient(cam){
  if(lastOrientation?.equals(cam.quaternion)&&lastEnglish===english)return
  lastOrientation=cam.quaternion.clone()
  lastEnglish=english
  const q=cam.quaternion.clone().invert()
  const project=v=>new Vector3(...v).applyQuaternion(q)
  let cube=''
  for(const [view,word,n,u,v] of dirs){
    const a=project(n),x=project(u),y=project(v)
    if(a.z<.003)continue
    const s=27.3
    const points=[[-1,1],[1,1],[1,-1],[-1,-1]].map(([i,j])=>[(a.x+i*x.x+j*y.x)*s,-(a.y+i*x.y+j*y.y)*s].join(',')).join(' ')
    const fill=a.y>.48?1:a.x>.38?3:2
    cube+=`<g data-view="${view}"><polygon points="${points}" fill="var(--face${fill})"/><text x="0" y="0" alignment-baseline="central" text-anchor="middle" transform="matrix(${x.x} ${-x.y} ${-y.x} ${y.y} ${a.x*s} ${-a.y*s})">${t(word)}</text></g>`
  }
  $('cube').innerHTML=cube
  const axis=axes.map(([l,c,v])=>[l,c,project(v)]).sort((a,b)=>a[2].z-b[2].z)
  $('axis').innerHTML=axis.map(([l,c,p])=>{
    const x=p.x*31,y=-p.y*31,k=Math.hypot(p.x,p.y)
    const f=k>.02?1+10/(31*k):1
    const hint=bi('正视 '+l+' 轴 · Shift 旋转 90° · Alt 旋转 15°','Look along '+l+' · Shift turns 90° · Alt turns 15°')
    return `<g data-triad="${l}"><title>${hint}</title><circle class="hit" cx="${x}" cy="${y}" r="12"/><line x1="0" y1="0" x2="${x}" y2="${y}" stroke="${c}" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="3.3" fill="${c}"/>`+
      (k>.15?`<text x="${x*f}" y="${y*f}" text-anchor="middle" alignment-baseline="central" fill="${c}">${l}</text>`:'')+'</g>'
  }).join('')+'<circle cx="0" cy="0" r="4.2" stroke="var(--cube)" stroke-width="1.3" fill="var(--axis)"/>'
}

export class Tree{
  constructor({select,visibility,focus}){
    this.select=select
    this.visibility=visibility
    this.focus=focus
    $('filter').addEventListener('input',()=>this.render())
    $('collapseTree').onclick=()=>{
      if(!this.nodes)return
      const expanded=this.nodes.some(n=>n.children.length&&n!==this.root&&n.open)
      for(const n of this.nodes)n.open=!expanded
      this.root.open=true
      this.render()
    }
    $('tree').onclick=e=>{
      const b=e.target.closest('button')
      if(!b||!this.nodes)return
      const n=this.nodes[Number(b.closest('.node').dataset.node)]
      if(!n)return
      if(b.classList.contains('fold')){n.open=!n.open;this.render()}
      else if(b.classList.contains('vis'))visibility(n.ids,n.ids.some(i=>!this.items[i].mesh.visible))
      else select(n,false,e.ctrlKey||e.metaKey)
    }
    $('tree').oncontextmenu=e=>{
      const row=e.target.closest('[data-node]')
      if(!row||!this.nodes||!this.context)return
      e.preventDefault()
      const n=this.nodes[+row.dataset.node]
      if(!this.selected?.multi||!n.ids.every(id=>this.selected.ids.includes(id)))select(n)
      this.context(e.clientX,e.clientY)
    }
    $('tree').ondblclick=e=>{
      const b=e.target.closest('.part')
      if(b&&this.nodes)focus(this.nodes[+b.closest('.node').dataset.node].ids)
    }
  }
  load(name,items,demo){
    this.demo=demo
    this.nodes=[]
    this.items=items
    this.selected=null
    this.leaves=[]
    this.groups=new Map()
    const create=(label,parent,leaf=null)=>{
      const index=this.nodes.length,depth=parent?parent.depth+1:0
      const node={index,original:label,label,parent,leaf,depth,ids:[],children:[],open:!parent||(demo&&label==='太阳轮与输入轴')}
      this.nodes.push(node)
      if(parent)parent.children.push(node)
      return node
    }
    this.root=create(name,null)
    for(const item of items){
      let parent=this.root
      parent.ids.push(item.id)
      for(const label of item.path){
        if(parent===this.root&&label===name)continue
        const key=parent.index+'#'+label
        if(!this.groups.has(key))this.groups.set(key,create(label,parent))
        parent=this.groups.get(key)
        parent.ids.push(item.id)
      }
      const n=create(item.name,parent,item.id)
      n.ids=[item.id]
      this.leaves.push(n)
    }
    this.relabel()
    $('filter').value=''
    $('tree').scrollTop=0
    this.render()
  }
  relabel(){
    for(const node of this.nodes||[]){
      node.label=this.demo?demoName(node.original):node.leaf!=null&&this.items[node.leaf].generated?
        generatedName(node.original):node.original
    }
  }
  setSelected(node,reveal=false){
    const multi=this.selected?.multi||node?.multi
    this.selected=node
    // Keep the clicked button alive between the two clicks of a double click.
    if(!reveal&&node&&!multi){
      const el=$('tree').querySelector('[data-node="'+node.index+'"]')
      if(el){
        $('tree').querySelector('.selected')?.classList.remove('selected')
        el.classList.add('selected')
        return
      }
    }
    if(node&&reveal&&!node.multi){
      for(let p=node.parent;p;p=p.parent)p.open=true
      if($('filter').value&&!node.label.toLowerCase().includes($('filter').value.toLowerCase()))$('filter').value=''
    }
    this.render()
    if(reveal)$('tree').querySelector('.selected')?.scrollIntoView({block:'nearest'})
  }
  render(){
    if(!this.nodes)return
    const query=$('filter').value.trim().toLowerCase()
    const rows=[]
    const visit=(n,match)=>{
      const hit=match||!query||n.label.toLowerCase().includes(query)
      const group=n.children.length>0
      const open=group&&(n.open||!!query)
      const start=rows.length
      rows.push(n)
      if(open)for(const child of n.children)visit(child,hit)
      if(!hit&&rows.length===start+1)rows.pop()
    }
    visit(this.root,false)
    const expanded=this.nodes.some(n=>n.children.length&&n!==this.root&&n.open)
    $('collapseTree').innerHTML=icon(expanded?'ChevronsDownUp':'ChevronsUpDown')
    $('collapseTree').title=t(expanded?'全部折叠':'全部展开')
    $('collapseTree').setAttribute('aria-label',$('collapseTree').title)
    $('collapseTree').disabled=this.groups.size===0
    const container=$('tree')
    if(!rows.length){container.innerHTML='<p class="empty">'+t('未找到匹配的零件')+'</p>';return}
    const selected=this.selected?.multi?new Set(this.selected.ids):null
    const create=n=>{
      const group=n.children.length>0,open=group&&(n.open||!!query)
      const shown=n.ids.filter(i=>this.items[i].mesh.visible).length
      const name=escape(n.label)
      const vis=t(shown===n.ids.length?'隐藏':'显示')
      const label=(open?bi('折叠','Collapse '):bi('展开','Expand '))+name
      const fold=group?`<button class="fold" aria-label="${label}" aria-expanded="${open}">${icon(open?'ChevronDown':'ChevronRight')}</button>`:'<span class="spacer"></span>'
      const symbol=group?n.parent?'Boxes':'Box':'Cuboid'
      return `<div class="node ${n===this.root?'top':''} ${n===this.selected||selected?.has(n.leaf)?'selected':''} ${shown?'':'dim'}" style="--depth:${Math.min(n.depth,6)}" data-node="${n.index}">
        ${fold}<button class="part" title="${name}">${icon(symbol)}<span class="ellip">${name}</span>${group?'<small>'+n.ids.length+'</small>':''}</button>
        <button class="vis ${shown>0&&shown<n.ids.length?'partial':''}" aria-label="${vis} ${name}" title="${vis}">${icon(shown?'Eye':'EyeOff')}</button></div>`
    }
    // Keep the number of live buttons bounded for very large assemblies.
    container.onscroll=null
    if(rows.length<450){container.innerHTML=rows.map(create).join('');return}
    const h=matchMedia('(max-width:860px),(max-height:490px)').matches?42:innerWidth>=1600?40:37
    const y=container.scrollTop, list=document.createElement('div')
    list.style.height=(h*rows.length)+'px'
    list.style.overflow='hidden'
    container.replaceChildren(list)
    container.scrollTop=y
    let first=-1
    const paint=()=>{
      const start=Math.max(0,Math.floor(container.scrollTop/h)-10)
      if(first===start)return
      first=start
      list.style.paddingTop=(h*start)+'px'
      list.innerHTML=rows.slice(start,start+Math.ceil(container.clientHeight/h)+22).map(create).join('')
    }
    container.onscroll=paint
    paint()
    if(this.selected&&!list.querySelector('.selected')){
      const idx=rows.indexOf(this.selected)
      if(idx>=0){container.scrollTop=h*Math.max(0,idx-3);paint()}
    }
  }
  clear(){
    this.nodes=null
    this.items=[]
    this.leaves=[]
    this.root=null
    this.groups=null
    this.selected=null
    $('tree').onscroll=null
    $('tree').replaceChildren()
  }
}
export class Paper{
  constructor(){
    const area=$('drawing')
    const pointers=new Map()
    const gesture=()=>{
      const [p,q]=[...pointers.values()]
      return q?[(p.x+q.x)/2,(p.y+q.y)/2,Math.max(2,Math.hypot(p.x-q.x,p.y-q.y))]:[p.x,p.y,1]
    }
    area.onpointerdown=e=>{
      area.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    }
    area.onpointermove=e=>{
      if(!pointers.has(e.pointerId))return
      const [x,y,d]=gesture()
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
      const [u,v,z]=gesture()
      const r=area.getBoundingClientRect()
      this.x+=u-x;this.y+=v-y
      this.zoom(z/d,u-r.left-r.width/2,v-r.top-r.height/2)
    }
    area.onpointerup=area.onpointercancel=area.onlostpointercapture=e=>pointers.delete(e.pointerId)
    area.onwheel=e=>{
      e.preventDefault()
      const dir=this.wheelIn==='down'&&!e.ctrlKey?-1:1
      const r=area.getBoundingClientRect()
      this.zoom(e.deltaY*dir>0?1/1.15:1.15,e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)
    }
    area.ondblclick=()=>this.reset()
    $('prevSheet').onclick=()=>this.set(this.page-1)
    $('nextSheet').onclick=()=>this.set(this.page+1)
    $('fitSheet').onclick=()=>this.reset()
  }
  load(doc){
    this.clear()
    this.urls=doc.sheets.map(bytes=>URL.createObjectURL(new Blob([bytes],{type:'image/png'})))
    this.format=doc.format
    this.relabel()
    $('pageTools').hidden=$('drawing').hidden=false
    document.body.classList.add('paper')
    this.set(0)
  }
  relabel(){
    $('sheetNotice').textContent=t(this.format==='SLDDRW'?'工程图 · 内嵌二维预览，分辨率取决于源文件':'文件缺少三维显示数据，当前仅为二维缩略图')
    $('sheet').onerror=()=>notify('内嵌预览图损坏，请换用 eDrawings 打开。')
    $('tree').innerHTML=this.urls.map((_,i)=>`<div class="node" style="--depth:0"><button class="part" data-page="${i}">${icon('FileImage')}<span>${this.format==='SLDDRW'?t('图页')+' '+(i+1):t('二维缩略图')}</span></button></div>`).join('')
    for(const b of $('tree').querySelectorAll('button'))b.onclick=()=>this.set(+b.dataset.page)
    $('tree').querySelectorAll('.node').forEach((el,j)=>el.classList.toggle('selected',this.page===j))
  }
  set(i){
    if(!this.urls?.[i])return
    this.page=i
    $('sheet').src=this.urls[i]
    $('pageLabel').textContent=(i+1)+' / '+this.urls.length
    $('prevSheet').disabled=i===0
    $('nextSheet').disabled=i+1===this.urls.length
    $('tree').querySelectorAll('.node').forEach((el,j)=>el.classList.toggle('selected',i===j))
    this.reset()
  }
  zoom(k,x=0,y=0){
    const scale=Math.max(.15,Math.min(this.scale*k,20))
    this.x=x+(this.x-x)*scale/this.scale
    this.y=y+(this.y-y)*scale/this.scale
    this.scale=scale
    $('percent').textContent=Math.round(this.scale*100)+'%'
    $('sheet').style.transform=`translate(-50%, -50%) translate(${this.x}px, ${this.y}px) scale(${this.scale})`
  }
  reset(){this.x=this.y=0;this.scale=1;this.zoom(1)}
  clear(){
    for(const url of this.urls||[])URL.revokeObjectURL(url)
    this.urls=null
    $('sheet').onerror=null
    $('sheet').removeAttribute('src')
    $('pageTools').hidden=$('drawing').hidden=true
    document.body.classList.remove('paper')
  }
}
