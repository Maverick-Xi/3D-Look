import {Box3,Matrix4,Quaternion,Triangle,Vector3} from 'three'

const X=new Vector3(1,0,0), Y=new Vector3(0,1,0), Z=new Vector3(0,0,1)
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n))

// The rotation centre is a world-space point picked on the surface. Preserve
// its position on screen even with a panned or tightly zoomed orthographic view.
export function turn(view,yaw,pitch,roll=0,axis=null){
  const q=view.camera.quaternion
  const point=view.pivot?.point
  const offset=point?.clone().sub(view.target).applyQuaternion(q.clone().invert())
  view.tween=null
  if(yaw)q.multiply(new Quaternion().setFromAxisAngle(Y,yaw))
  if(pitch)q.multiply(new Quaternion().setFromAxisAngle(X,pitch))
  if(axis)q.premultiply(new Quaternion().setFromAxisAngle(axis,roll))
  else if(roll)q.multiply(new Quaternion().setFromAxisAngle(Z,roll))
  q.normalize()
  if(point)view.target.copy(point).sub(offset.applyQuaternion(q))
  view.moving(true)
}

// Orthographic rectangle selection. Reject via projected bounds first. A left
// to right window requires containment, a right to left window accepts a
// triangle crossing the window even when none of its vertices are inside.
export function windowIds(view,x0,y0,x1,y1){
  view.updateCamera()
  view.root.updateMatrixWorld(true)
  const l=Math.min(x0,x1),r=Math.max(x0,x1),t=Math.min(y0,y1),b=Math.max(y0,y1)
  const cross=x0>x1
  const rect=new Box3(new Vector3(l,t,0),new Vector3(r,b,1))
  const camera=view.camera
  const projection=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  const pixel=new Matrix4().set(view.w/2,0,0,view.w/2,0,-view.h/2,0,view.h/2,0,0,0,0,0,0,0,1)
  pixel.multiply(projection)
  const mat=new Matrix4(),tri=new Triangle(),ids=[]
  const plane=view.section?view.getPlane():null
  const box=new Box3(),edge=new Vector3()
  const points=[tri.a,tri.b,tri.c]
  for(const it of view.items){
    if(!it.mesh.visible)continue
    mat.multiplyMatrices(pixel,it.mesh.matrixWorld)
    if(plane){
      // Keep the clipping half-space in the third coordinate.
      const p=plane.clone().applyMatrix4(it.mesh.matrixWorld.clone().invert())
      const e=mat.elements
      e[2]=p.normal.x;e[6]=p.normal.y;e[10]=p.normal.z;e[14]=p.constant
    }
    rect.max.z=plane?Number.MAX_VALUE:1
    box.copy(it.geo.boundingBox).applyMatrix4(mat)
    if(!rect.intersectsBox(box))continue
    if(rect.containsBox(box)){ids.push(it.id);continue}
    const pos=it.geo.attributes.position,idx=it.geo.index
    const point=(v,i)=>v.fromBufferAttribute(pos,idx?idx.getX(i):i).applyMatrix4(mat)
    let picked=false
    const n=idx?.count||pos.count
    for(let i=0;i<n;i+=3){
      point(tri.a,i);point(tri.b,i+1);point(tri.c,i+2)
      if(cross){
        // An axis-aligned box with an unbounded z extent loses precision in
        // the SAT test. Cap its depth just beyond the current triangle.
        rect.max.z=Math.max(1,tri.a.z,tri.b.z,tri.c.z)+1
        if(rect.intersectsTriangle(tri)){picked=true;break}
      }else{
        let outside=false
        for(let j=0;j<3;j++){
          const v=points[j],next=points[(j+1)%3]
          if(v.z>=0){
            if(!rect.containsPoint(v)){outside=true;break}
            picked=true
          }
          // The clipped polygon also has vertices along the cut. Check these
          // even when all the original vertices outside the window are hidden.
          if(plane&&(v.z>=0)!==(next.z>=0)){
            edge.lerpVectors(v,next,v.z/(v.z-next.z)).setZ(0)
            if(!rect.containsPoint(edge)){outside=true;break}
          }
        }
        if(outside){picked=false;break}
      }
    }
    if(picked)ids.push(it.id)
  }
  return ids
}

export function bindNavigation(v){
  const el=v.canvas,pointers=v.pointers
  const gesture=()=>{
    const [a,b]=[...pointers.values()]
    return [(a.x+b.x)/2,(a.y+b.y)/2,Math.max(4,Math.hypot(a.x-b.x,a.y-b.y))]
  }
  const moveTo=e=>{
    const p=v.coords(e.clientX,e.clientY)
    if(e.pointerType!=='touch')v.cursor=p
    return p
  }
  const getAction=e=>{
    if(e.pointerType==='touch')return v.nav==='pan'?'pan':'orbit'
    if(v.controls==='solidworks'){
      if(e.button===1)return e.ctrlKey?'pan':e.shiftKey?'zoom':e.altKey?'roll':'orbit'
      if(e.button===2)return 'pan'
      if(v.nav==='select')return 'window'
    }
    return e.button!==0||e.shiftKey||v.nav==='pan'?'pan':'orbit'
  }
  el.addEventListener('contextmenu',e=>e.preventDefault())
  el.addEventListener('auxclick',e=>e.preventDefault())
  el.addEventListener('pointerleave',()=>{v.cursor=null})
  el.addEventListener('pointerdown',e=>{
    if(!v.items.length||e.button>2)return
    e.preventDefault()
    el.focus({preventScroll:true})
    el.setPointerCapture(e.pointerId)
    const [x,y]=moveTo(e)
    v.tween=null
    pointers.set(e.pointerId,{x,y,x0:x,y0:y,click:true,action:getAction(e),add:e.ctrlKey||e.metaKey,button:e.button})
    if(pointers.size>1)for(const f of pointers.values())f.click=false
    el.classList.toggle('left',e.button===0)
    el.classList.add('holding')
  })
  el.addEventListener('pointermove',e=>{
    const [x,y]=moveTo(e)
    const f=pointers.get(e.pointerId)
    if(!f)return
    if(pointers.size>=2){
      const [x0,y0,d0]=gesture()
      f.x=x; f.y=y
      const [x1,y1,d1]=gesture()
      v.zoom(d0/d1,x0,y0)
      v.pan(x1-x0,y1-y0)
      return
    }
    if(f.click&&Math.hypot(x-f.x0,y-f.y0)<(e.pointerType==='touch'?6:3))return
    f.click=false
    v.lastClick=null
    const dx=x-f.x,dy=y-f.y
    f.x=x;f.y=y
    if(f.action==='window')v.events.marquee?.(f)
    else if(f.action==='pan')v.pan(dx,dy)
    else if(f.action==='zoom')v.zoom(Math.exp(clamp(dy*.009,-.7,.7)),f.x0,f.y0)
    else if(f.action==='roll'){
      const [cx,cy]=v.pivot?v.project(v.pivot.point):[v.w/2,v.h*v.viewportCenter()]
      const ax=x-dx-cx,ay=y-dy-cy,bx=x-cx,by=y-cy
      const angle=Math.atan2(ax*by-ay*bx,ax*bx+ay*by)
      turn(v,0,0,Math.min(Math.hypot(ax,ay),Math.hypot(bx,by))<22?dx*.008:angle)
    }
    else{
      const s=Math.PI/Math.max(275,Math.min(v.w,v.h)*.88)
      turn(v,-dx*s,-dy*s)
    }
  })
  const release=e=>{
    const f=pointers.get(e.pointerId)
    if(!f)return
    pointers.delete(e.pointerId)
    if(!pointers.size)el.classList.remove('holding','left')
    if(f.action==='window')v.events.marquee?.(null)
    if(e.type!=='pointerup')return
    if(!f.click){
      if(f.action==='window')v.events.window?.(windowIds(v,f.x0,f.y0,f.x,f.y),f.add)
      return
    }
    const last=v.lastClick,now=performance.now()
    const double=last&&last.button===f.button&&now-last.time<380&&Math.hypot(f.x-last.x,f.y-last.y)<9
    v.lastClick=double?null:{x:f.x,y:f.y,time:now,button:f.button}
    if(f.button===1&&v.controls==='solidworks'){
      if(double){v.pivot=null;v.events.fit();return}
      v.pivot=v.pick(f.x,f.y)
      v.events.pivot?.(v.pivot)
    }else if(f.button===2&&v.controls==='solidworks'){
      v.events.context?.(v.pick(f.x,f.y),e.clientX,e.clientY)
    }else if(f.button===0){
      const hit=v.pick(f.x,f.y,v.nav==='measure')
      if(v.nav!=='measure'&&double&&!f.add)v.fit(null,hit?[hit.id]:null)
      else v.events.pick(hit,f.add)
    }
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(event,release)
  el.addEventListener('wheel',e=>{
    e.preventDefault()
    const factor=e.deltaMode===1?16:e.deltaMode===2?120:1
    // Touchpad pinch is reported as Ctrl+wheel. Keep its physical direction.
    const dir=!e.ctrlKey&&v.wheelIn==='down'?-1:1
    v.zoom(Math.exp(clamp(dir*e.deltaY*factor*(e.ctrlKey?.007:.00165),-.65,.65)),...v.coords(e.clientX,e.clientY))
  },{passive:false})
}
