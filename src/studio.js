import * as T from 'three'

// Camera-space softboxes. A turn of the part moves the highlights, with no
// HDR, cube map or environment downloads. All shading is in linear RGB.
const vertex=/* glsl */`
  varying vec3 vN;
  varying vec2 screen;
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
    gl_Position=projectionMatrix*mvPosition;screen=gl_Position.xy;
    #include <clipping_planes_vertex>
  }
`
const fragment=/* glsl */`
  varying vec3 vN;
  varying vec2 screen;
  varying vec3 tint;
  uniform vec3 base;
  uniform float alpha;
  uniform float selected;
  uniform float gloss;
  uniform float sketch;
  #include <clipping_planes_pars_fragment>

  float strip(float x, float a, float w, float blur){
    return 1.0-smoothstep(w,w+blur,abs(x-a));
  }
  void main(){
    #include <clipping_planes_fragment>
    vec3 n=normalize(vN);
    if(!gl_FrontFacing)n=-n;
    vec3 r=reflect(normalize(vec3(.44*screen,-1.)),n);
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
    gl_FragColor=vec4(max(col,vec3(.0)),alpha);
    #include <colorspace_fragment>
  }
`
export function surface(item,mode,dark){
  const wire=mode==='wire',xray=mode==='xray'
  const opacity=xray?.31:wire?.57:item.alpha
  const rgb=item.color
  const colored=Math.max(rgb.r,rgb.g,rgb.b)-Math.min(rgb.r,rgb.g,rgb.b)
  const gloss=item.isDemo?(colored>.1?.61:.72):.38
  const material=new T.ShaderMaterial({
    vertexShader:vertex,fragmentShader:fragment,uniforms:{
      base:{value:wire?new T.Color(dark?0x91baff:0x2b4975):rgb},
      selected:{value:item.selected?1:0},alpha:{value:opacity},gloss:{value:gloss},sketch:{value:wire?1:0}
    },vertexColors:!!item.geo.attributes.color,side:T.DoubleSide,clipping:true,
    transparent:opacity<.999,depthWrite:opacity>=.999,wireframe:wire,
    polygonOffset:mode==='edges',polygonOffsetFactor:1,polygonOffsetUnits:1,
  })
  material.forceSinglePass=true
  return material
}

// A single depth-aware pass, only when the viewport is still. Orthographic
// view makes depth linear. Use the closer slope at each pixel to reject silhouettes.
const occlusion=/* glsl */`
  uniform sampler2D colorBuffer;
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
    vec4 col=texture2D(colorBuffer,uvScreen);
    if(col.a<.0001)discard;
    float z=texture2D(depthBuffer,uvScreen).r;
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
    gl_FragColor=vec4(col.rgb*k/max(col.a,.001),col.a);
    #include <colorspace_fragment>
    gl_FragColor.rgb*=col.a;
  }
`
export class AmbientPass{
  constructor(renderer){
    // Some GLES WebViews fail to resolve a multisampled depth texture and
    // silently return a clear frame. Avoid multisampled offscreen buffers on
    // touch devices. This also reduces peak mobile GPU memory.
    const samples=matchMedia('(pointer: coarse)').matches||/Android|iPhone|iPad/.test(navigator.userAgent)
      ? 0 : Math.min(4,renderer.capabilities.maxSamples)
    const rt=this.target=new T.WebGLRenderTarget(1,1,{samples,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
    const mat=this.mat=new T.ShaderMaterial({
      uniforms:{colorBuffer:{value:rt.texture},depthBuffer:{value:rt.depthTexture},px:{value:new T.Vector2()},
        zPixels:{value:0},radius:{value:24},strength:{value:2.82}},
      vertexShader:`varying vec2 uvScreen; void main(){uvScreen=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:occlusion,depthWrite:false,depthTest:false
    })
    this.scene=new T.Scene()
    this.scene.add(new T.Mesh(new T.PlaneGeometry(2,2),mat))
    this.camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  }
  render(renderer,scene,camera){
    const {x:w,y:h}=renderer.getDrawingBufferSize(new T.Vector2())
    this.target.setSize(w,h)
    const u=this.mat.uniforms
    u.px.value.set(1/w,1/h)
    u.zPixels.value=(camera.far-camera.near)*h/(camera.top-camera.bottom)
    u.radius.value=Math.max(9,Math.min(50,h*.032))
    renderer.setRenderTarget(this.target)
    renderer.clear()
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
    renderer.clear()
    renderer.render(this.scene,this.camera)
  }
  release(){this.target.setSize(1,1)}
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
      vertexShader:`void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader:`void main(){
        float band=step(.83,fract((gl_FragCoord.x+gl_FragCoord.y)/10.0));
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
