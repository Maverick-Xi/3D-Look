import * as T from 'three'
import {AmbientPass,CutPass,surface} from './studio.js'
import {writeGlb} from './glb.js'

const vec=(...args)=>new T.Vector3(...args)
const X=vec(1,0,0),Y=vec(0,1,0),Z=vec(0,0,1)
const clamp=T.MathUtils.clamp
const dirs={front:[0,0,1],rear:[0,0,-1],right:[1,0,0],left:[-1,0,0],top:[0,1,0],bottom:[0,-1,0],iso:[.68,.52,1]}
const orientation=key=>new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(vec(...dirs[key]),vec(),
  key==='top'?vec(0,0,-1):key==='bottom'?Z:Y))
function free(items){
  const geos=new Set()
  for(const it of items){
    geos.add(it.geo)
    it.mesh.material.dispose()
    if(it.lines){geos.add(it.lines.geometry);it.lines.material.dispose()}
  }
  for(const g of geos)g.dispose()
}
function geometry(m){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(m.position,3))
  if(m.index)g.setIndex(new T.BufferAttribute(m.index,1))
  if(m.normal)g.setAttribute('normal',new T.BufferAttribute(m.normal,3))
  else g.computeVertexNormals()
  if(m.colors)g.setAttribute('color',new T.BufferAttribute(m.colors,3,true))
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}

// The transformed corners of a local bounding box overestimate the size of
// rotated cylinders. For inspection dimensions, reduce the actual vertices.
function actualBounds(geo,transform){
  const e=transform.elements
  if(!e[1]&&!e[2]&&!e[4]&&!e[6]&&!e[8]&&!e[9])return geo.boundingBox.clone().applyMatrix4(transform)
  const box=new T.Box3(),p=vec(),a=geo.attributes.position
  for(let i=0;i<a.count;i++)box.expandByPoint(p.fromBufferAttribute(a,i).applyMatrix4(transform))
  return box
}

// Only invalidate on interaction, model changes, resize or a finite camera tween.
export class Viewer{
  constructor(canvas,events){
    this.canvas=canvas
    this.events=events
    const renderer=this.renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,stencil:true,powerPreference:'default'})
    renderer.autoClear=false
    renderer.setClearColor(0,0)
    this.scene=new T.Scene()
    this.root=new T.Group()
    this.scene.add(this.root)
    this.camera=new T.OrthographicCamera(-1,1,1,-1,.01,1000)
    this.camera.layers.enable(1)
    this.ambient=new AmbientPass(renderer)
    this.cutPass=new CutPass()
    this.target=vec()
    this.radius=1
    this.span=3
    this.fitSpan=3
    this.mode='solid'
    this.nav='orbit'
    this.quality='balanced'
    this.dark=false
    this.items=[]
    this.pointers=new Map()
    this.dims=new T.Vector2()
    this.animate=!matchMedia('(prefers-reduced-motion: reduce)').matches
    this.bind()
    this.resize()
    new ResizeObserver(()=>this.resize()).observe(canvas)
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.lost=true;events.error('图形设备暂停，正在等待恢复。')})
    canvas.addEventListener('webglcontextrestored',()=>{this.lost=false;this.invalidate()})
  }
  resize(){
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight
    if(!w||!h)return
    const oldW=this.w,oldH=this.h
    this.w=w;this.h=h
    this.reduceDpi=this.quality==='fast'
    this.pixelRatio=Math.max(.65,Math.min(devicePixelRatio,this.reduceDpi?1:2,Math.sqrt((this.quality==='fine'?5400000:3200000)/(w*h))))
    this.setResolution(false)
    if(this.items.length&&oldW&&oldH&&(oldW!==w||oldH!==h)){
      const next=this.framing(this.camera.quaternion,this.items)
      const ratio=this.fitSpan/this.span
      this.span=next.span/ratio
      this.fitSpan=next.span
      if(Math.abs(ratio-1)<.01)this.target.copy(next.target)
      this.tween=null
    }
    this.invalidate()
  }
  setResolution(moving){
    const scale=moving&&(this.triangles>400000 || this.pixelRatio>1.42 || this.reduceDpi)?Math.min(this.pixelRatio,1):this.pixelRatio
    if(this.dims.x===this.w&&this.dims.y===this.h&&this.ratio===scale)return
    this.ratio=scale
    this.dims.set(this.w,this.h)
    this.renderer.setDrawingBufferSize(this.w,this.h,scale)
  }
  load(doc){
    const items=[], cache=new Map(), box=new T.Box3()
    try{
      for(const [id,m] of doc.meshes.entries()){
        let geo=cache.get(m.position)
        if(!geo||m.colors||geo.index?.array!==(m.index??undefined)||m.normal&&geo.attributes.normal?.array!==m.normal){
          geo=geometry(m)
          if(!m.colors)cache.set(m.position,geo)
        }
        const matrix=m.matrix?new T.Matrix4().fromArray(m.matrix):new T.Matrix4()
        const bounds=actualBounds(geo,matrix)
        const center=bounds.getCenter(vec())
        const color=new T.Color().setRGB(...m.rgb,T.SRGBColorSpace)
        const item={id,name:m.name,path:m.path||[],isDemo:!!doc.isDemo,geo,bounds,center,color,
          alpha:m.alpha??1,hidden:m.hidden,selected:false,base:matrix,offset:vec()}
        const mesh=item.mesh=new T.Mesh(geo,surface(item,'solid',this.dark))
        mesh.matrixAutoUpdate=false
        mesh.matrix.copy(matrix)
        mesh.visible=!m.hidden
        mesh.userData.id=id
        items.push(item)
        box.union(bounds)
      }
      const d=box.getSize(vec()).length()
      if(!items.length||!Number.isFinite(d)||d<1e-9)throw Error('没有可显示的几何尺寸。')
    }catch(e){free(items);throw e}
    this.clear()
    this.items=items
    this.triangles=doc.triangles
    this.explodeAxis=doc.isDemo?'z':'radial'
    this.box=box
    this.origin=box.getCenter(vec())
    this.radius=box.getSize(vec()).length()/2
    this.root.position.copy(this.origin).negate()
    const none=items.every(it=>!it.mesh.visible)
    for(const item of items){
      this.root.add(item.mesh)
      if(none)item.mesh.visible=true
      item.radial=item.center.clone().sub(this.origin)
      const len=item.radial.length()
      if(len>1e-8)item.radial.multiplyScalar(1.35+this.radius*.18/len)
      else item.radial.set(0,0,-.22*this.radius)
    }
    this.root.updateMatrixWorld(true)
    this.mode='solid'
    this.nav='orbit'
    this.section=null
    this.explosion=0
    this.offsets(this.explodeAxis)
    this.edges=new WeakMap()
    this.home(true)
  }
  clear(){
    this.tween=null
    this.pointers.clear()
    this.lastClick=null
    this.canvas.classList.remove('holding')
    this.root.clear()
    free(this.items)
    this.items=[]
    this.section=null
    this.renderer.clippingPlanes=[]
    this.root.position.set(0,0,0)
    this.renderer.renderLists.dispose()
    this.ambient.release()
    this.invalidate()
  }
  bounds(items=this.items){
    const b=new T.Box3()
    for(const it of items)if(it.mesh.visible)b.union(it.bounds.clone().translate(it.offset.clone().multiplyScalar(this.explosion)))
    if(b.isEmpty())b.copy(this.box)
    return b.translate(this.root.position)
  }
  // Fit to the actual projected vertices, not the sphere around a long shaft.
  framing(q,items){
    const inv=new T.Matrix4().makeRotationFromQuaternion(q.clone().invert())
    this.root.updateMatrixWorld(true)
    const matrix=new T.Matrix4(), p=vec(), bounds=new T.Box3()
    let tested=0
    for(const it of items){
      if(!it.mesh.visible)continue
      matrix.multiplyMatrices(inv,it.mesh.matrixWorld)
      const a=it.geo.attributes.position
      tested+=a.count
      if(tested>1600000){bounds.union(it.geo.boundingBox.clone().applyMatrix4(matrix));continue}
      const e=matrix.elements
      let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
      const v=a.array
      for(let i=0;i<v.length;i+=3){
        const x=v[i],y=v[i+1],z=v[i+2]
        const sx=e[0]*x+e[4]*y+e[8]*z+e[12], sy=e[1]*x+e[5]*y+e[9]*z+e[13]
        if(sx<x0)x0=sx
        if(sx>x1)x1=sx
        if(sy<y0)y0=sy
        if(sy>y1)y1=sy
      }
      bounds.expandByPoint(p.set(x0,y0,0))
      bounds.expandByPoint(p.set(x1,y1,0))
    }
    if(bounds.isEmpty())bounds.copy(this.bounds()).applyMatrix4(inv)
    const d=bounds.getSize(vec())
    const width=this.w<=600?.89:.83
    const height=(this.h<510?.64:this.h<660?.70:.745)*(this.explosion ? .91 : 1)
    return {target:bounds.getCenter(vec()).applyQuaternion(q),
      span:Math.max(d.x*this.h/this.w/width,d.y/height,this.radius*.0001)}
  }
  home(instant=false){this.fit('iso',null,instant)}
  fit(view=null,ids=null,instant=false){
    if(!this.items.length)return
    const q=view?orientation(view):this.camera.quaternion.clone()
    const items=ids?ids.map(i=>this.items[i]).filter(Boolean):this.items
    const {target,span}=this.framing(q,items)
    if(!ids)this.fitSpan=span
    if(instant||!this.animate){
      this.tween=null
      this.camera.quaternion.copy(q)
      this.target.copy(target)
      this.span=span
    }else this.tween={start:performance.now(),qa:this.camera.quaternion.clone(),qb:q,ta:this.target.clone(),tb:target,sa:this.span,sb:span}
    this.invalidate()
  }
  style(mode,force=false){
    if(mode===this.mode&&!force)return
    const edges=mode==='edges'
    if(edges&&this.triangles>800000){
      this.events.error('此模型超过 80 万个三角面，已保留当前显示方式。可使用线框快速查看。')
      return
    }
    for(const it of this.items){
      const mesh=it.mesh
      mesh.material.dispose()
      mesh.material=surface(it,mode,this.dark)
      if(edges&&!it.lines){
        let geometry=this.edges.get(it.geo)
        if(!geometry){
          geometry=new T.EdgesGeometry(it.geo,25)
          this.edges.set(it.geo,geometry)
        }
        it.lines=new T.LineSegments(geometry,new T.LineBasicMaterial({transparent:true,opacity:.64}))
        it.lines.layers.set(1)
        it.lines.raycast=()=>{}
        mesh.add(it.lines)
      }
      if(it.lines){
        it.lines.visible=edges
        it.lines.material.color.setHex(this.dark?0x10223d:0x1e2e40)
      }
    }
    this.mode=mode
    this.invalidate()
  }
  highlight(ids){
    const set=new Set(ids)
    for(const it of this.items){
      it.selected=set.has(it.id)
      it.mesh.material.uniforms.selected.value=it.selected?1:0
    }
    this.invalidate()
  }
  show(ids,visible){
    for(const id of ids)this.items[id].mesh.visible=visible
    this.invalidate()
  }
  offsets(axis){
    this.explodeAxis=axis
    if(axis==='radial'){
      for(const it of this.items)it.offset.copy(it.radial)
      return
    }
    // Keep parts lying in the same transverse plane together. A rank term
    // separates closely spaced layers even if their centres are very near.
    const row=it=>Math.round(it.center[axis]*200/this.radius)
    const ranks=[...new Set(this.items.map(row))].sort((a,b)=>a-b)
    const rank=new Map(ranks.map((key,i)=>[key,(i-(ranks.length-1)/2)/Math.max(1,ranks.length-1)]))
    const same=ranks.length===1
    for(const it of this.items){
      it.offset.set(0,0,0)
      const fraction=same?it.id/Math.max(1,this.items.length-1)-.5:rank.get(row(it))
      it.offset[axis]=2.25*(it.center[axis]-this.origin[axis])+fraction*this.radius*2.2
      // The demonstration GLB also has a designed disassembly order, e.g.
      // screw heads stay with their stems when pulling the flange from the shaft.
      if(axis==='z'&&it.isDemo){
        const group=it.path[0],name=it.name
        if(group==='减速器壳体'){
          it.offset.z=/法兰精加工|前端止口/.test(name)?178:/前法兰/.test(name)?122:/内齿圈/.test(name)?54:
            /后安装|安装孔/.test(name)?-194:/密封圈/.test(name)?-20:-104
        }else if(group==='行星架与输出轴'){
          it.offset.z=/行星架/.test(name)?-38:/后轴承/.test(name)?-281:-356
        }else if(group?.startsWith('行星轮组')){
          it.offset.z=/销轴/.test(name)?178:/轴承|铜衬/.test(name)?128:76
        }else if(group==='太阳轮与输入轴'){
          it.offset.z=/输入轴|轴孔/.test(name)?274:/止动环/.test(name)?233:141
        }else if(group==='法兰紧固件'){
          it.offset.z=name.startsWith('垫圈')?236:322
        }
      }
    }
  }
  explode(t){
    const prev=this.fitSpan/this.span
    this.explosion=t
    for(const it of this.items){
      const mesh=it.mesh
      mesh.matrix.copy(it.base)
      const e=mesh.matrix.elements
      e[12]+=it.offset.x*t
      e[13]+=it.offset.y*t
      e[14]+=it.offset.z*t
      mesh.matrixWorldNeedsUpdate=true
    }
    this.tween=null
    this.root.updateMatrixWorld(true)
    const fit=this.framing(this.camera.quaternion,this.items)
    this.fitSpan=fit.span
    this.span=fit.span/Math.max(.65,Math.min(prev,1.35))
    this.target.copy(fit.target)
    this.moving()
  }
  setSection(section){
    this.section=section
    this.invalidate()
  }
  getPlane(){
    const {axis,ratio,flip}=this.section
    const b=this.bounds()
    const d=b.min[axis]+(b.max[axis]-b.min[axis])*ratio
    const n=vec()
    n[axis]=flip?1:-1
    return new T.Plane(n,-d*n[axis])
  }
  updateCamera(){
    const cam=this.camera, dist=this.radius*9
    cam.position.copy(Z).applyQuaternion(cam.quaternion).multiplyScalar(dist).add(this.target)
    cam.near=.01*this.radius
    cam.far=this.radius*21
    cam.left=-this.span*.5*this.w/this.h
    cam.right=-cam.left
    cam.top=this.span*(.5-Math.min(.105,(this.explosion?56:36)/this.h))
    cam.bottom=cam.top-this.span
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
  draw(still=true){
    const r=this.renderer
    if(this.lost||!this.w||!this.h)return
    this.setResolution(!still)
    this.updateCamera()
    r.setRenderTarget(null)
    r.clippingPlanes=this.section?[this.getPlane()]:[]
    if(still&&!this.section&&this.items.length&&this.quality!=='fast'&&
      (this.mode==='solid'||this.mode==='edges')&&this.triangles<2500000){
      this.ambient.render(r,this.scene,this.camera)
    }else{
      r.clear()
      if(this.section)this.cutPass.render(r,this.scene,this.camera,r.clippingPlanes[0],this.bounds(),this.mode)
      r.render(this.scene,this.camera)
    }
    this.events.frame?.()
  }
  invalidate(){
    if(this.frame)return
    this.frame=requestAnimationFrame(t=>{
      this.frame=null
      const a=this.tween
      if(a){
        const u=clamp((t-a.start)/325,0,1), k=u*u*(3-2*u)
        this.camera.quaternion.slerpQuaternions(a.qa,a.qb,k)
        this.target.lerpVectors(a.ta,a.tb,k)
        this.span=a.sa+(a.sb-a.sa)*k
        if(u<1)this.invalidate()
        else this.tween=null
      }
      this.draw(!this.dragging&&!this.tween)
    })
  }
  moving(){
    this.dragging=true
    clearTimeout(this.stop)
    this.stop=setTimeout(()=>{this.dragging=false;this.invalidate()},135)
    this.invalidate()
  }
  coords(clientX,clientY){
    const rc=this.canvas.getBoundingClientRect()
    return [clientX-rc.left,clientY-rc.top]
  }
  zoom(factor,x=this.w/2,y=this.h/2){
    if(!this.items.length)return
    this.tween=null
    const span=clamp(this.span*factor,this.radius*.00005,this.radius*200)
    const v=vec((x-this.w/2)/this.h,this.camera.top/this.span-y/this.h,0).applyQuaternion(this.camera.quaternion)
    this.target.addScaledVector(v,this.span-span)
    this.span=span
    this.moving()
  }
  pan(dx,dy){
    this.target.addScaledVector(vec(-dx,dy,0).applyQuaternion(this.camera.quaternion),this.span/this.h)
    this.moving()
  }
  pick(x,y,snap=false){
    const caster=new T.Raycaster()
    this.updateCamera()
    this.root.updateMatrixWorld(true)
    caster.setFromCamera(new T.Vector2(2*x/this.w-1,1-2*y/this.h),this.camera)
    const clip=this.section?this.getPlane():null
    const hits=caster.intersectObjects(this.items.filter(i=>i.mesh.visible).map(i=>i.mesh),false)
    const hit=hits.find(h=>!clip||clip.distanceToPoint(h.point)>=-1e-5)
    if(!hit)return null
    const id=hit.object.userData.id
    let point=hit.point,snapped=false
    if(snap&&hit.face){
      const a=hit.object.geometry.attributes.position
      let dist=this.span/this.h*10
      for(const i of [hit.face.a,hit.face.b,hit.face.c]){
        const p=vec().fromBufferAttribute(a,i).applyMatrix4(hit.object.matrixWorld)
        const d=p.distanceTo(hit.point)
        if(d<dist&&(!clip||clip.distanceToPoint(p)>=-1e-5)){point=p;dist=d;snapped=true}
      }
    }
    return {id,point,snapped}
  }
  project(p){
    const q=p.clone().project(this.camera)
    return [(q.x+1)*this.w/2,(1-q.y)*this.h/2]
  }
  bind(){
    const el=this.canvas
    const fingers=this.pointers
    const gesture=()=>{
      const [a,b]=[...fingers.values()]
      return [(a.x+b.x)/2,(a.y+b.y)/2,Math.max(4,Math.hypot(a.x-b.x,a.y-b.y))]
    }
    el.addEventListener('contextmenu',e=>e.preventDefault())
    el.addEventListener('pointerdown',e=>{
      if(!this.items.length||e.button>2)return
      e.preventDefault()
      el.setPointerCapture(e.pointerId)
      const [x,y]=this.coords(e.clientX,e.clientY)
      this.tween=null
      fingers.set(e.pointerId,{x,y,x0:x,y0:y,click:true,pan:e.button!==0||e.shiftKey||this.nav==='pan'})
      if(fingers.size>1)for(const f of fingers.values())f.click=false
      el.classList.add('holding')
    })
    el.addEventListener('pointermove',e=>{
      const f=fingers.get(e.pointerId)
      if(!f)return
      const [x,y]=this.coords(e.clientX,e.clientY)
      if(fingers.size>=2){
        const [x0,y0,d0]=gesture()
        f.x=x; f.y=y
        const [x1,y1,d1]=gesture()
        this.zoom(d0/d1,x0,y0)
        this.pan(x1-x0,y1-y0)
        return
      }
      if(f.click&&Math.hypot(x-f.x0,y-f.y0)<(e.pointerType==='touch'?6:3))return
      f.click=false
      const dx=x-f.x,dy=y-f.y
      f.x=x; f.y=y
      if(f.pan)this.pan(dx,dy)
      else{
        const s=Math.PI/Math.max(275,Math.min(this.w,this.h)*.88)
        const q=this.camera.quaternion
        q.multiply(new T.Quaternion().setFromAxisAngle(Y,-dx*s))
        q.multiply(new T.Quaternion().setFromAxisAngle(X,-dy*s)).normalize()
        this.moving()
      }
    })
    const release=e=>{
      const f=fingers.get(e.pointerId)
      if(!f)return
      fingers.delete(e.pointerId)
      if(!fingers.size)el.classList.remove('holding')
      if(e.type==='pointerup'&&f.click&&e.button===0){
        const hit=this.pick(f.x,f.y,this.nav==='measure')
        const last=this.lastClick, now=performance.now()
        if(this.nav!=='measure'&&last&&now-last.time<325&&Math.hypot(f.x-last.x,f.y-last.y)<9){
          this.fit(null,hit?[hit.id]:null)
          this.lastClick=null
        }else{
          this.events.pick(hit)
          this.lastClick={x:f.x,y:f.y,time:now}
        }
      }
    }
    for(const event of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(event,release)
    el.addEventListener('wheel',e=>{
      e.preventDefault()
      const factor=e.deltaMode===1?16:e.deltaMode===2?120:1
      this.zoom(Math.exp(clamp(e.deltaY*factor*(e.ctrlKey?.007:.00165),-.65,.65)),...this.coords(e.clientX,e.clientY))
    },{passive:false})
  }
  snapshot(){
    this.draw(true)
    const out=document.createElement('canvas')
    out.width=this.canvas.width;out.height=this.canvas.height
    const ctx=out.getContext('2d')
    ctx.fillStyle=this.dark?'#182231':'#f3f6fa'
    ctx.fillRect(0,0,out.width,out.height)
    ctx.drawImage(this.canvas,0,0)
    return new Promise((resolve,reject)=>out.toBlob(blob=>blob?resolve(blob):reject(Error('截图生成失败。')),'image/png'))
  }
  glb(){return writeGlb(this.items)}
}
