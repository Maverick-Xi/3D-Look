import {Viewer} from '../src/viewer.js'
import {readGlb} from '../src/glb.js'
import {Vector3} from 'three'

window.probe=b64=>{
  const canvas=document.querySelector('canvas')
  const v=new Viewer(canvas,{pick(){},error:message=>{throw Error(message)}})
  const model=readGlb(Uint8Array.from(atob(b64),c=>c.charCodeAt(0)))
  model.isDemo=true
  model.triangles=model.meshes.reduce((n,m)=>n+(m.index?.length??m.position.length/3)/3,0)
  v.load(model)
  v.animate=false
  const gl=v.renderer.getContext(),w=canvas.width,h=canvas.height
  const metrics={},images={}
  function draw(name,still=true){
    v.draw(still)
    const data=new Uint8Array(w*h*4)
    if(w===canvas.width&&h===canvas.height){
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data)
    }else{
      // Compare the supersampled image at the original CSS pixel centres.
      const screen=document.createElement('canvas')
      screen.width=w;screen.height=h
      const ctx=screen.getContext('2d')
      ctx.setTransform(1,0,0,-1,0,h)
      ctx.imageSmoothingQuality='high'
      ctx.drawImage(canvas,0,0,w,h)
      data.set(ctx.getImageData(0,0,w,h).data)
    }
    if(name)images[name]=canvas.toDataURL()
    return data
  }
  const compare=(name,src,dst,dx=0,dy=0,z=1,resampled=false)=>{
    let sum=0,samples=0,outliers=0
    for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
      const u=(x+.5-w/2)*z+w/2-.5+dx
      const t=(y+.5-h/2)*z+h/2-.5-dy
      if(u<2||u>=w-2||t<2||t>=h-2)continue
      const a=(y*w+x)*4,b=(t*w+u)*4
      if(src[a+3]<254||dst[b+3]<254)continue
      // Exclude silhouettes and subpixel edges when resampling a curved face.
      if((z!==1||resampled)&&[-4,4,-4*w,4*w].some(k=>src[a+k+3]<254||
        [0,1,2].some(c=>Math.abs(src[a+k+c]-src[a+c])>8)))continue
      const err=(Math.abs(src[a]-dst[b])+Math.abs(src[a+1]-dst[b+1])+Math.abs(src[a+2]-dst[b+2]))/3
      sum+=err
      if(err>6)outliers++
      samples++
    }
    metrics[name]={avg:+(sum/samples).toFixed(4),outliers:+(outliers/samples).toFixed(5),samples}
  }
  const first=draw('rest'),stamp=v.ambient.generation
  v.pan(92,37)
  const moving=draw('moving',false)
  const panned=draw('panned')
  compare('motion',moving,panned)
  compare('pan',first,panned,92,37)
  v.home(true);v.updateCamera()
  v.zoom(1/3,w/2,h/2)
  const duringZoom=draw(null,false)
  const widths={normal:w,during:canvas.width}
  compare('duringZoom',first,duringZoom,0,0,3)
  const zoomed=draw('zoomed')
  widths.balanced=canvas.width
  compare('settled',duringZoom,zoomed,0,0,1,true)
  compare('zoom',first,zoomed,0,0,3)
  const cached=stamp!=null&&stamp===v.ambient.generation
  v.quality='fine';v.resize();draw();widths.fine=canvas.width
  v.quality='fast';v.resize();draw();widths.fast=canvas.width
  v.quality='balanced';v.resize()
  v.home(true);v.updateCamera()
  const point=new Vector3(11,-6,3), [x,y]=v.project(point)
  for(let i=0;i<12;i++)v.zoom(.95,x,y)
  v.updateCamera()
  const [x1,y1]=v.project(point),pointerError=Math.hypot(x-x1,y-y1)
  v.home(true)
  v.quality='fast';v.resize()
  const fast=draw('fast')
  compare('ao',first,fast)
  v.pan(-100,-21)
  compare('fastPan',fast,draw(),-100,-21)
  v.quality='balanced';v.resize();v.home(true)
  v.camera.quaternion.multiply(v.camera.quaternion.clone()).normalize()
  compare('turn',first,draw())
  const rotationInvalidated=stamp!==v.ambient.generation
  const prior=v.ambient.generation
  v.show([0,1,2],false);draw()
  const visibilityInvalidated=prior!==v.ambient.generation
  // An inclined ledge creates a discontinuity smaller than one occlusion
  // texel. A magnified view must retain the lower shadow without bleeding
  // it over the bright upper plate.
  const plate=(lo,hi,z)=>({
    position:new Float32Array([-1,-1,z,lo,-1,z,hi,1,z,-1,1,z]),
    index:new Uint16Array([0,1,2,0,2,3]),rgb:[.52,.66,.82],name:'Plate'
  })
  v.load({meshes:[plate(1,1,0),plate(-.67,.67,.05)],triangles:4})
  v.fit('front',null,true)
  v.zoom(1/16,w/2,h*v.viewportCenter())
  const close=draw('ledge'),[cx,cy]=v.project(new Vector3())
  let bleed=0,shadow=0,count=0
  for(let y=10;y<h-10;y++){
    const edge=Math.floor(cx+.67*(y+.5-h+cy))
    const green=offset=>close[(y*w+edge+offset)*4+1]
    bleed+=Math.abs(green(-3)-green(-28))
    shadow+=green(-28)-green(4)
    count++
  }
  const ledge={bleed:bleed/count,shadow:shadow/count}
  return {metrics,images,widths,ledge,cached,rotationInvalidated,visibilityInvalidated,pointerError,glError:gl.getError()}
}
