import * as T from 'three'

// Camera-space softboxes. A turn of the part moves the highlights, with no
// HDR, cube map or environment downloads. All shading is in linear RGB.
const vertex=/* glsl */`
  varying vec3 vN;
  varying vec3 studio;
  varying vec3 tint;
  #include <clipping_planes_pars_vertex>
  void main(){
    #ifdef USE_COLOR
      tint=color;
    #else
      tint=vec3(1.0);
    #endif
    vec4 mvPosition=modelViewMatrix*vec4(position,1.0);
    vN=normalMatrix*normal;
    gl_Position=projectionMatrix*mvPosition;
    // The scene root already centres the import in world space. Applying only
    // view rotation keeps the light rig independent of pan, zoom and aspect.
    studio=mat3(viewMatrix)*(modelMatrix*vec4(position,1.0)).xyz;
    #include <clipping_planes_vertex>
  }
`
const fragment=/* glsl */`
  varying vec3 vN;
  varying vec3 studio;
  varying vec3 tint;
  uniform float lightScale;
  uniform vec4 occlusionFrame;
  uniform highp sampler2D occlusionDepth;
  uniform highp sampler2D occlusionMap;
  uniform vec3 base;
  uniform float alpha;
  uniform float selected;
  uniform float gloss;
  uniform float sketch;
  #include <clipping_planes_pars_fragment>

  // Interpolate the cached occlusion only across neighbouring samples of
  // this surface. A tap across a hole or step belongs to a different depth.
  float shadow(vec3 normal){
    float size=float(textureSize(occlusionMap,0).x);
    vec2 p=((studio.xy-occlusionFrame.xy)*occlusionFrame.z+.5)*size-.5;
    float z=.5-(studio.z-occlusionFrame.w)*occlusionFrame.z*(2./3.);
    vec2 f=fract(p);
    vec4 w=vec4(1.-f.x,f.x,1.-f.x,f.x)*vec4(1.-f.y,1.-f.y,f.y,f.y);
    vec4 ao,dist;
    for(int i=0;i<4;i++){
      ivec2 q=ivec2(floor(p))+ivec2(i%2,i/2);
      ao[i]=texelFetch(occlusionMap,q,0).r;
      dist[i]=texelFetch(occlusionDepth,q,0).r;
    }
    vec4 gap=abs(dist-z)*(1.5*size*max(.2,abs(normal.z)));
    w*=1.-smoothstep(vec4(1.1),vec4(2.4),gap);
    float sum=dot(w,vec4(1.));
    return sum>.001?dot(ao,w)/sum:1.;
  }
  float strip(float x, float a, float w, float blur){
    return 1.0-smoothstep(w,w+blur,abs(x-a));
  }
  void main(){
    #include <clipping_planes_fragment>
    vec3 n=normalize(vN);
    if(!gl_FrontFacing)n=-n;
    vec3 r=reflect(normalize(vec3(studio.xy*lightScale,-1.)),n);
    float v=clamp(n.z,0.,1.);
    vec3 body=base*tint;
    vec3 key=normalize(vec3(-.52,.79,.54));
    float kd=max(dot(n,key),0.);
    float fill=max(0.,dot(n,normalize(vec3(.86,.13,.48))));
    float rim=max(0.,dot(n,normalize(vec3(.28,.85,-.62))));
    float diff=.18+.14*n.y+.64*kd+.24*fill+.24*rim;
    vec3 light=vec3(.18,.22,.29)*(.64+.56*r.y);
    light+=vec3(1.00,.98,.95)*strip(r.y+.12*r.x,.68,.098,.25)*(.58-.30*r.x);
    light+=vec3(.92,.96,1.00)*strip(r.x+.21*r.y,-.73,.10,.22)*smoothstep(-.65,.5,r.z)*.84;
    light+=vec3(.84,.91,1.0)*strip(r.x-.1*r.y,.82,.036,.18)*.77;
    light+=vec3(.95,.96,1.)*strip(r.y+.06*r.x,-.48,.035,.25)*.46;
    light+=vec3(1.,.98,.96)*pow(max(dot(r,key),0.),21.)*1.62;
    light+=vec3(.58,.69,.82)*pow(max(dot(r,normalize(vec3(.67,.4,-.45))),0.),10.);
    float fres=pow(1.-v,4.);
    vec3 f=mix(vec3(.046),body,gloss);
    vec3 col=body*diff*(1.-.58*gloss)+light*mix(f,vec3(.69),fres);
    col+=body*.08;col+=vec3(.06,.085,.13)*fres;
    col=col/(1.+max(col-.59,vec3(0.))*.74);
    col=mix(col,vec3(.027,.24,.95)*(.62+kd*.6)+.1*light,.63*selected);
    col=mix(col,base,sketch);
    if(occlusionFrame.z>0. && alpha>=.999){
      col*=shadow(n);
    }
    gl_FragColor=vec4(max(col,vec3(.0)),alpha);
    #include <colorspace_fragment>
  }
`
export function surface(item,mode,dark,lighting){
  const wire=mode==='wire',xray=mode==='xray'
  const opacity=xray?.31:wire?.57:item.alpha
  const rgb=item.useBase?item.partBase:item.color
  const colored=Math.max(rgb.r,rgb.g,rgb.b)-Math.min(rgb.r,rgb.g,rgb.b)
  const gloss=item.isDemo?(colored>.1?.61:.72):.38
  const material=new T.ShaderMaterial({
    vertexShader:vertex,fragmentShader:fragment,uniforms:{...lighting,
      base:{value:wire?new T.Color(dark?0x91baff:0x2b4975):rgb},
      selected:{value:item.selected?1:0},alpha:{value:opacity},gloss:{value:gloss},sketch:{value:wire?1:0}
    },vertexColors:!item.useBase&&!!item.geo.attributes.color,side:T.DoubleSide,clipping:true,
    transparent:opacity<.999,depthWrite:opacity>=.999,wireframe:wire,
    polygonOffset:mode==='edges',polygonOffsetFactor:1,polygonOffsetUnits:1,
  })
  material.forceSinglePass=true
  return material
}

// Orthographic ambient occlusion. Sample a depth map in the model's frame,
// independent of screen pixels. Reuse it whenever only framing has changed.
const occlusion=/* glsl */`
  uniform highp sampler2D depthBuffer;
  uniform vec2 px;
  uniform float zPixels;
  uniform float radius;
  uniform float strength;
  varying vec2 uvScreen;
  float diff(vec2 delta,float z){
    return (z-texture2D(depthBuffer,uvScreen+px*delta).x)*zPixels;
  }
  float small(float a, float b){return abs(a)<abs(b)?a:b;}
  void main(){
    float z=texture2D(depthBuffer,uvScreen).r;
    if(z>=.99999){gl_FragColor=vec4(1.);return;}
    float x=small(diff(vec2(-1.,0.),z),-diff(vec2(1.,0.),z));
    float y=small(diff(vec2(0.,-1.),z),-diff(vec2(0.,1.),z));
    vec3 n=normalize(vec3(x,y,1.));
    float ao=0.0;
    float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float a=noise*6.2831853;
    vec2 dir=vec2(cos(a),sin(a));
    mat2 rot=mat2(-.7373689,.6754903,-.6754903,-.7373689);
    for(int i=0;i<36;i++){
      float u=(float(i)+.5+noise)*.0277778;
      vec2 off=dir*(1.5+radius*u*u);
      dir=rot*dir;
      float d=diff(off,z);
      vec3 vd=vec3(off,d);
      float l=max(.01,length(vd));
      float angle=(dot(n,vd)-.36)/l;
      ao+=max(angle-.055,0.)*(1.-smoothstep(radius*.5,radius*5.8,l));
    }
    float k=max(.14,1.-strength*ao/36.);
    gl_FragColor=vec4(k,k,k,1.);
  }
`
export class AmbientPass{
  constructor(){
    this.compact=matchMedia('(pointer: coarse)').matches||/Android|iPhone|iPad/.test(navigator.userAgent)
    // Single-sample textures also work on GLES drivers that cannot resolve
    // multisampled depth. The final colour pass still uses native canvas AA.
    this.depth=new T.WebGLRenderTarget(1,1,{format:T.RedFormat,
      depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
    this.ao=new T.WebGLRenderTarget(1,1,{format:T.RedFormat,depthBuffer:false})
    this.depthMaterial=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})
    this.lightCamera=new T.OrthographicCamera()
    this.lightCamera.layers.set(2)
    this.scene=new T.Scene()
    this.mat=new T.ShaderMaterial({
      uniforms:{depthBuffer:{value:this.depth.depthTexture},px:{value:new T.Vector2()},
        zPixels:{value:0},radius:{value:24},strength:{value:2.82}},
      vertexShader:`varying vec2 uvScreen; void main(){uvScreen=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:occlusion,depthWrite:false,depthTest:false
    })
    this.scene.add(new T.Mesh(new T.PlaneGeometry(2,2),this.mat))
    this.camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
    this.uniforms={
      lightScale:{value:1},
      occlusionFrame:{value:new T.Vector4(0,0,0,0)},
      occlusionDepth:{value:this.depth.depthTexture},
      occlusionMap:{value:this.ao.texture}
    }
    this.generation=0
    this.dirty=true
  }
  prepare(viewer,enabled){
    const {renderer,scene,camera,quality}=viewer
    const frame=this.uniforms.occlusionFrame.value
    if(!enabled){frame.z=0;return}
    const size=quality==='fine'?(this.compact?1024:1536):(this.compact?640:1024)
    const cam=this.lightCamera
    if(!this.dirty&&this.ao.width===size&&cam.quaternion.equals(camera.quaternion)){
      frame.z=this.scale
      return
    }
    const bounds=viewer.bounds(),center=bounds.getCenter(new T.Vector3())
    const radius=Math.max(viewer.radius*1e-5,bounds.getSize(new T.Vector3()).length()*.51)
    cam.quaternion.copy(camera.quaternion)
    cam.position.set(0,0,2*radius).applyQuaternion(cam.quaternion).add(center)
    cam.left=cam.bottom=-radius
    cam.right=cam.top=radius
    cam.near=.5*radius
    cam.far=3.5*radius
    cam.updateProjectionMatrix()
    const projected=center.applyQuaternion(cam.quaternion.clone().invert())
    this.scale=.5/radius
    frame.set(projected.x,projected.y,this.scale,projected.z)
    this.depth.setSize(size,size)
    this.ao.setSize(size,size)
    const u=this.mat.uniforms
    u.px.value.set(1/size,1/size)
    u.zPixels.value=1.5*size
    u.radius.value=size*.03
    const override=scene.overrideMaterial
    const target=renderer.getRenderTarget()
    try{
      renderer.setRenderTarget(this.depth)
      renderer.clear()
      scene.overrideMaterial=this.depthMaterial
      renderer.render(scene,cam)
      renderer.setRenderTarget(this.ao)
      renderer.clear()
      renderer.render(this.scene,this.camera)
    }finally{
      scene.overrideMaterial=override
      renderer.setRenderTarget(target)
    }
    this.dirty=false
    this.generation++
  }
  release(){
    this.dirty=true
    this.uniforms.occlusionFrame.value.z=0
    this.ao.setSize(1,1)
    this.depth.setSize(1,1)
  }
}

// Closed surfaces get a hatched section cap through a winding-number stencil.
export class CutPass {
  constructor(){
    const stencil=(side,op)=>new T.MeshBasicMaterial({side,colorWrite:false,depthWrite:false,depthTest:false,
      stencilWrite:true,stencilFunc:T.AlwaysStencilFunc,stencilZPass:op,stencilZFail:op,stencilFail:op})
    this.front=stencil(T.FrontSide,T.DecrementWrapStencilOp)
    this.back=stencil(T.BackSide,T.IncrementWrapStencilOp)
    this.scene=new T.Scene()
    this.cap=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
      side:T.DoubleSide,stencilWrite:true,stencilRef:0,stencilFunc:T.NotEqualStencilFunc,
      vertexShader:`varying vec2 hatch;void main(){
        hatch=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader:`varying vec2 hatch;void main(){
        float u=(hatch.x+hatch.y)*86.;
        float w=max(.001,fwidth(u));
        float band=(1.-smoothstep(.065-w*.5,.065+w*.5,abs(fract(u)-.5)))*(1.-smoothstep(.4,.9,w));
        gl_FragColor=vec4(mix(vec3(.96,.55,.17),vec3(1.,.79,.39),band),1.);
      }`
    }))
    this.scene.add(this.cap)
  }
  render(renderer,scene,camera,plane,bounds,mode){
    const layers=camera.layers.mask
    camera.layers.set(0)
    scene.overrideMaterial=this.back
    renderer.render(scene,camera)
    scene.overrideMaterial=this.front
    renderer.render(scene,camera)
    scene.overrideMaterial=null
    camera.layers.mask=layers
    const save=renderer.clippingPlanes
    renderer.clippingPlanes=[]
    const center=bounds.getCenter(new T.Vector3())
    plane.projectPoint(center,this.cap.position)
    this.cap.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),plane.normal)
    this.cap.scale.setScalar(bounds.getSize(new T.Vector3()).length()*1.01)
    if(mode!=='wire'&&mode!=='xray')renderer.render(this.scene,camera)
    renderer.clippingPlanes=save
  }
}
