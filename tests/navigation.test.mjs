import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BufferGeometry,Float32BufferAttribute,Mesh,OrthographicCamera,Plane,Group,Vector3} from 'three'
import {windowIds,turn} from '../src/navigation.js'

function fixture(){
  const camera=new OrthographicCamera(-50,50,50,-50,1,200)
  camera.position.z=100
  const root=new Group(),items=[]
  function triangle(x,y,z=0){
    const geo=new BufferGeometry()
    geo.setAttribute('position',new Float32BufferAttribute([0,0,2,40,0,-2,0,40,-2],3))
    geo.computeBoundingBox()
    const mesh=new Mesh(geo)
    mesh.position.set(x,y,z)
    root.add(mesh)
    items.push({id:items.length,geo,mesh})
    return mesh
  }
  return {camera,root,items,w:100,h:100,triangle,updateCamera:()=>camera.updateMatrixWorld()}
}

test('window and crossing selection use projected triangles and respect hidden instances',()=>{
  const view=fixture()
  view.triangle(-20,-20)
  view.triangle(-20,-20).visible=false
  assert.deepEqual(windowIds(view,29,29,71,71),[0])
  assert.deepEqual(windowIds(view,39,51,42,53),[])
  assert.deepEqual(windowIds(view,42,51,39,53),[0])
  assert.deepEqual(windowIds(view,65,34,62,36),[])
  view.root.position.x=15
  assert.deepEqual(windowIds(view,42,51,39,53),[])
})

test('section selection includes cut vertices and ignores clipped triangles',()=>{
  const view=fixture()
  view.triangle(-20,-20)
  view.triangle(-20,-20,-6)
  view.section=true
  view.getPlane=()=>new Plane(new Vector3(0,0,1),0)
  assert.deepEqual(windowIds(view,28,65,35,72),[])
  assert.deepEqual(windowIds(view,28,49,51,72),[0])
  assert.deepEqual(windowIds(view,36,55,33,61),[0])
  assert.deepEqual(windowIds(view,62,64,59,66),[])
})

test('compound rotations preserve a picked pivot in camera coordinates',()=>{
  const view=fixture()
  view.target=new Vector3(7,9,11)
  view.pivot={point:new Vector3(-37,16,2)}
  view.moving=rotating=>assert.equal(rotating,true)
  const position=()=>view.pivot.point.clone().sub(view.target).applyQuaternion(view.camera.quaternion.clone().invert())
  const start=position()
  for(let i=0;i<140;i++){
    turn(view,.01,.03,-.013)
    turn(view,0,0,.14,new Vector3(0,1,0))
  }
  assert.ok(start.distanceTo(position())<1e-9)
})
