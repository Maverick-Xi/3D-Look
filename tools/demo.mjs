// An original inspection example, built at packaging time. Geometry is in mm.
// The front cover is omitted to make the reduction stage visible. This is a
// display model, with clearances and tooth profiles simplified for preview.
import * as T from 'three'
import {mergeVertices,toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js'
import {writeGlb} from '../src/glb.js'

const TAU=Math.PI*2
const P=(r,a)=>[r*Math.cos(a),r*Math.sin(a)]
const black=0x27313d, blue=0x153763, blue2=0x205593, navy=0x193e6b, zinc=0x808a9a,
  steel=0xc9d2db, alu=0xc9d1d6, dark=0x465362, bronze=0xe99336, brass=0xf5ad50, rubber=0x19222a

function final(geometry,crease=30){
  geometry.deleteAttribute('uv')
  const g=mergeVertices(toCreasedNormals(geometry,crease*Math.PI/180),.0001)
  g.computeBoundingBox()
  return g
}
function lathe(points,n=128){
  return final(new T.LatheGeometry(points.concat([points[0]]).map(p=>new T.Vector2(...p)),n).rotateX(Math.PI/2))
}
function tube(r1,r2,z,h,c=.25,n=128){
  const t=Math.min((r2-r1)*.4,h*.4,c)
  return lathe([[r1+t,z],[r2-t,z],[r2,z+t],[r2,z+h-t],[r2-t,z+h],[r1+t,z+h],[r1,z+h-t],[r1,z+t]],n)
}
function circle(r,x=0,y=0,n=96,phase=0){
  return Array.from({length:n},(_,i)=>{
    const [a,b]=P(r,TAU*i/n+phase)
    return [x+a,y+b]
  })
}
function roundPlate(d,r){
  const a=d/2-r
  return [[a,a],[-a,a],[-a,-a],[a,-a]].flatMap(([x,y],i)=>
    Array.from({length:17},(_,j)=>{
      const [u,v]=P(r,(i+j/16)*TAU/4)
      return [x+u,y+v]
    }))
}
function radials(n,offset,rad,phase=0,res=36){
  return Array.from({length:n},(_,i)=>circle(rad,...P(offset,i*TAU/n+phase),res))
}
function solid(contour,holes,z,h,b=.32,crease=28){
  const points=a=>a.map(v=>new T.Vector2(...v))
  const shape=new T.Shape(points(contour))
  for(const hole of holes)shape.holes.push(new T.Path(points(hole)))
  const geo=new T.ExtrudeGeometry(shape,{depth:h-2*b,bevelEnabled:b>0,
    bevelSegments:1,bevelSize:b,bevelThickness:b,bevelOffset:-b,steps:1})
  return final(geo.translate(0,0,z+b),crease)
}
function gear(teeth,phase=0,internal=false){
  const pitch=teeth, root=pitch-2.4, tip=pitch+2, a=Math.PI/teeth
  // Involute flank samples, mirrored about each tooth centre.
  const base=pitch*Math.cos(Math.PI/9), inv=r=>{
    const t=Math.acos(Math.min(1,base/r))
    return Math.tan(t)-t
  }
  const flank=r=>a/2+inv(pitch)-inv(r)+(internal?.0025:-.0025)
  const out=[]
  for(let i=0;i<teeth;i++){
    const off=i*2*a+phase, low=Math.max(base,root+.42)
    const add=(r,t)=>out.push(P(r,off+t))
    add(root,-a)
    add(root,-flank(low)-.018)
    add(root+.18,-flank(low)-.005)
    for(let k=0;k<=4;k++){
      const r=low+(tip-low)*k/4
      add(r,-flank(r))
    }
    add(tip,0)
    for(let k=4;k>=0;k--){
      const r=low+(tip-low)*k/4
      add(r,flank(r))
    }
    add(root+.18,flank(low)+.005)
    add(root,flank(low)+.018)
  }
  return out
}
export function makeDemo(){
  const items=[]
  function add(group,name,geometry,col,x=0,y=0,rz=0){
    const mesh=new T.Mesh(geometry)
    mesh.rotation.z=rz
    mesh.position.set(x,y,0)
    mesh.updateMatrix()
    items.push({name,mesh,color:new T.Color(col),path:group?[group]:[]})
  }
  function pattern(count,r,group,shapes,phase=0){
    for(let i=0;i<count;i++){
      const a=phase+i*TAU/count, [x,y]=P(r,a)
      for(const [name,geo,col,rot=0] of shapes)add(group,name+' · '+(i+1),geo,col,x,y,rot+a)
    }
  }
  // Precision stepped housing, mounting flange, and rear bearing.
  add('减速器壳体','圆筒机座',lathe([[49,-61],[72,-61],[74,-59],[74,-52],[76,-50],[78,-50],[80,-48],
    [80,-17],[85,-16],[86,-15],[86,-12],[85,-11],[75,-11],[73,-12],[73,-14],[49,-14]],160),blue)
  add('减速器壳体','后安装法兰',solid(roundPlate(165,24),[circle(70),...radials(4,92,6.4,TAU/8,52)],
    -56,13,1.2),blue2)
  const mountRing=tube(6.5,10.6,-43.1,.6,.16,56)
  pattern(4,92,'减速器壳体',[['安装孔衬套',mountRing,zinc]],TAU/8)
  for(let i=0;i<4;i++){
    const z=-40+i*6
    add('减速器壳体','散热环 '+(i+1),tube(79.5,82.4,z,3,.52,160),blue2)
  }
  add('减速器壳体','定位环',tube(79.6,80.4,-18.5,1.6,.17),zinc)
  add('减速器壳体','前盖密封圈',tube(72,85.25,-11.5,1.4,.15),rubber)
  add('减速器壳体','前法兰',solid(circle(88,0,0,192),[circle(73,0,0,160),...radials(12,80.7,3.25,0,32)],-10.1,22.6,.85),blue2)
  add('减速器壳体','法兰精加工面',solid(circle(86.5,0,0,192),[circle(74,0,0,160),...radials(12,80.7,5.25,0,44)],12.5,.7,.14),steel)
  add('减速器壳体','前端止口',tube(73,74,11.9,1.7,.25,160),navy)
  add('减速器壳体','内齿圈',solid(circle(73,0,0,160),[gear(66,0,true)],-10.65,22.6,.15,18),0x738396)
  add('减速器壳体','内齿圈车削面',tube(69.8,72.45,11.93,.26,.08,160),zinc)
  // The planet carrier is behind the gear faces.
  add('行星架与输出轴','行星架',solid(circle(68.0,0,0,160),[circle(12),...radials(3,42,6.4,Math.PI/2)],-20,9,.65),0x233045)
  add('行星架与输出轴','后轴承座',tube(22,53,-63,42,1.2),zinc)
  add('行星架与输出轴','后轴承密封圈',tube(18,30,-65,2,.25),black)
  add('行星架与输出轴','输出轴套',tube(13.5,22,-67,45,.56),steel)
  add('行星架与输出轴','空心输出轴',tube(7,13.5,-85,57,.85),steel)
  // 18T sun, three 24T planets, 66T ring. All share a common 2 mm module.
  const sunAngle=Math.PI/2
  add('太阳轮与输入轴','太阳轮  Z18',solid(gear(18,sunAngle),[circle(10)],-9,23,.26,21),bronze)
  add('太阳轮与输入轴','太阳轮轴肩',tube(9.9,14.1,14,2.3,.45),brass)
  add('太阳轮与输入轴','止动环',tube(9.65,11.8,16.3,1.1,.22),black)
  add('太阳轮与输入轴','输入轴',lathe([[4,-20],[10,-20],[10,17.4],[9.5,18.1],[9.5,37],[8.6,38],[5.25,38],[4,36.75]]),steel)
  add('太阳轮与输入轴','轴孔',tube(2.6,4.05,28,6,.26,64),black)
  const core=solid(gear(24,Math.PI/24),[circle(9.6),...radials(6,15.15,3.55,0,40)],-9.6,20.6,.32,22)
  const bearing=tube(7.4,10.45,11,1.3,.26,80)
  const bush=tube(5.9,8.4,-9,22.6,.35,80)
  const pin=solid(circle(5.85,0,0,64),[circle(2.84,0,0,6)],-16,30.8,.35,24)
  const rim=tube(18.95,20.4,11,.23,.06,96)
  const recess=tube(.1,2.8,9,.5,.01,36)
  for(let i=0;i<3;i++){
    const a=Math.PI/2+i*TAU/3, [x,y]=P(42,a), group='行星轮组 0'+(i+1)
    add(group,'行星齿轮  Z24',core,alu,x,y,a)
    add(group,'轮缘',rim,zinc,x,y)
    add(group,'轴承外圈',bearing,black,x,y)
    add(group,'铜衬套',bush,bronze,x,y)
    add(group,'内六角销轴',pin,dark,x,y,a+.14)
    add(group,'销轴内孔',recess,rubber,x,y)
  }
  // Socket caps, washers and recessed hex sockets on the front bolt circle.
  const washer=tube(2.9,5.1,12.45,.78,.12,48)
  const head=solid(circle(4.48,0,0,36),[circle(2.52,0,0,6)],13.23,3.75,.35,24)
  const bolt=tube(.06,3.0,-24,37.3,.21,32)
  pattern(12,80.7,'法兰紧固件',[['内六角螺钉',head,black,.17],['垫圈',washer,zinc],['螺杆',bolt,rubber]])
  return writeGlb(items)
}
