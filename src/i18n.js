// The UI dictionary is in the same offline bundle as the application.
// Translate label keys only. File names and CAD metadata never go through it.
export let english=false
export function setLocale(value){
  english=value==='en'
  document.documentElement.lang=english?'en':'zh-CN'
}
export const bi=(zh,en)=>english?en:zh

const messages=new Map([
  ['打开模型 (Ctrl+O)','Open model (Ctrl+O)'],['打开','Open'],['模型',' model'],
  ['文件菜单','File menu'],['查看文件信息','File information'],['示例','Demo'],
  ['在本机处理模型，不上传文件','Models stay on your device'],['离线模式','Offline'],
  ['保存视图截图 (P)','Save screenshot (P)'],['保存视图截图','Save screenshot'],
  ['切换深色模式','Switch to dark mode'],['切换浅色模式','Switch to light mode'],['切换主题','Toggle theme'],
  ['显示设置','Settings'],['使用帮助 (?)','Help (?)'],['使用帮助','Help'],['支持作者','Support the author'],
  ['全屏预览 (F11)','Full screen (F11)'],['全屏预览','Full screen'],['更多','More'],
  ['模型结构','Model tree'],['全部折叠','Collapse all'],['全部展开','Expand all'],
  ['收起侧栏 (Tab)','Close sidebar'],['收起侧栏','Close sidebar'],
  ['搜索零件名称','Search parts'],['搜索零件','Search parts'],['模型信息','Model info'],
  ['三维模型。拖动旋转，右键平移，滚轮缩放。','3D viewport. Use the controls or press F1 for navigation help.'],
  ['文件内嵌的二维预览','Embedded 2D preview'],['展开模型结构 (Tab)','Show model tree'],
  ['展开模型结构','Show model tree'],['显示样式','Display style'],['实体着色','Shaded'],
  ['着色带边线','Shaded with edges'],['三角线框','Wireframe'],['半透明','Transparent'],
  ['背景网格 (G)','Grid (G)'],['背景网格','Grid'],['查看文件详情','File details'],
  ['部分引用缺失','Missing references'],['方位立方体','View cube'],['选择标准视图 (1–7)','Choose view (1–7)'],
  ['标准视图','Views'],['聚焦 (F)','Zoom to selection'],['聚焦','Zoom to selection'],
  ['隐藏 (H)','Hide (H)'],['显示 (H)','Show (H)'],['隐藏','Hide'],['显示','Show'],
  ['只显示选中项 (I)','Isolate (I)'],['隔离','Isolate'],['取消选择 (Esc)','Clear selection (Esc)'],
  ['取消选择','Clear selection'],['显示全部','Show all'],['放大 (+)','Zoom in (+)'],['放大','Zoom in'],
  ['适应窗口','Zoom to fit'],['缩小 (-)','Zoom out (-)'],['缩小','Zoom out'],['查看工具','View tools'],
  ['选择','Select'],['选择与框选','Select or drag a selection box'],['旋转 (R)','Rotate (R)'],['旋转','Rotate'],
  ['平移 (T)','Pan (T)'],['平移','Pan'],['适应窗口 (F)','Zoom to fit (F)'],['适应','Fit'],
  ['剖切 (S)','Section (S)'],['剖切','Section'],['爆炸视图 (X)','Exploded view (X)'],['爆炸','Explode'],
  ['两点测距 (M)','Measure between two points (M)'],['测距','Measure'],['恢复初始视图 (Home)','Reset (Home)'],
  ['复位','Reset'],['上一页','Previous sheet'],['下一页','Next sheet'],['用 eDrawings 查看','Open in eDrawings'],
  ['左键旋转','Left drag to rotate'],['右键平移','Right drag to pan'],['滚轮缩放','Scroll to zoom'],
  ['双击聚焦','Double-click to focus'],['单指旋转　双指缩放与平移','Drag to rotate · Pinch to zoom'],
  ['松开以预览模型','Drop to open'],['装配体和引用的零件可以一起拖入','Drop the assembly and its referenced parts together'],
  ['关闭 (Esc)','Close (Esc)'],['关闭','Close'],['取消加载','Cancel'],
  ['前','Front'],['后','Back'],['左','Left'],['右','Right'],['上','Top'],['下','Bottom'],
  ['前视图','Front'],['后视图','Back'],['左视图','Left'],['右视图','Right'],['俯视图','Top'],
  ['仰视图','Bottom'],['等轴测','Isometric'],['正视于','Normal to'],['以此点旋转','Set rotation centre'],
  ['清除旋转中心','Clear rotation centre'],['退出隔离','Exit isolation'],
  ['请先在模型表面单击要正视的面。','Click a face on the model first.'],
  ['打开模型','Open model'],['打开模型…','Open model…'],['内置示例','Sample assembly'],
  ['文件信息','File information'],['保存截图','Save screenshot'],['导出轻量 GLB','Export GLB'],
  ['浅色模式','Light mode'],['深色模式','Dark mode'],['保存 GLB','Save GLB'],['导出 GLB','Export GLB'],
  ['无法打开模型','Could not open model'],['文件读取失败','File read failed'],
  ['选择其他文件','Choose another file'],['快速模式重试','Retry in Fast mode'],
  ['正在读取本地文件','Reading local file'],['正在启动本地 CAD 内核','Starting the offline CAD engine'],
  ['正在读取曲面并生成网格','Tessellating surfaces'],['正在解析模型','Reading model'],
  ['已使用引用零件补充装配，请核对显示配置。','Parts were loaded from references. Check the displayed configuration.'],
  ['文件格式','Format'],['文件大小','File size'],['三角面数','Triangles'],['包围盒估算','Approx. bounds'],
  ['预览类型','Preview'],['内嵌二维图','Embedded 2D image'],['预览页数','Pages'],
  ['请点击模型表面。','Click the model surface.'],['径向','Radial'],
  ['退出 (Esc)','Exit (Esc)'],['退出','Exit'],['反向剖切','Flip section'],['剖切位置','Section position'],
  ['爆炸程度','Explosion distance'],['重新测量','Clear measurement'],
  ['已选起点，请点击终点','Select the second point'],['点选模型表面两点，靠近顶点时吸附','Pick two points. Nearby vertices snap.'],
  ['截图失败，请重试。','Could not save the screenshot. Try again.'],
  ['仅导出当前可见的三角网格、位置与颜色。会保留爆炸位置，剖切效果和测距标记不写入文件。','Exports visible meshes, colours and positions, including exploded positions. Cuts and measurement marks are omitted.'],
  ['适合传到手机离线查看。导出的网格无法还原实体特征，不能作为加工依据。','Use the GLB for offline viewing on a phone. It contains no editable CAD features and is unsuitable for manufacturing.'],
  ['文件名','File name'],['格式','Format'],['大小','Size'],['零件或实体','Parts or bodies'],
  ['内嵌图页','Embedded sheets'],['装配配置','Configuration'],['解析精度','Tessellation'],
  ['显示源文件内嵌的二维位图，清晰度和页数由保存时的内容决定。','The saved file determines the resolution and number of embedded 2D images.'],
  ['显示保存时的三角网格。不同的配置、隐藏状态和外观可能与 SolidWorks 重建结果不同。','This preview uses the saved display mesh. Configurations, visibility and appearance may differ from a rebuilt SOLIDWORKS model.'],
  ['内置装配示例，省略前盖以便观察传动结构。仅用于演示浏览操作。','The sample gearbox has its front cover removed so you can see the gears. It is for demonstration only.'],
  ['仅预览内嵌静态三角网格和底色。','Only embedded static meshes and base colours are shown.'],
  ['网格未声明单位，包围盒与测距均按毫米估算。','The mesh has no declared unit. Dimensions and distances assume millimetres.'],
  ['界面主题','Theme'],['浅色','Light'],['深色','Dark'],['预览质量','Quality'],
  ['快速','Fast'],['均衡','Balanced'],['精细','Fine'],['完成','Done'],['按当前质量重新加载','Reload at this quality'],
  ['界面语言','Language'],['鼠标操作','Mouse controls'],['经典','Classic'],['滚轮放大方向','Zoom in by scrolling'],
  ['向上','Up'],['向下','Down'],
  ['打开内置示例','Open sample'],['当前浏览器不允许全屏预览。','This browser blocked full screen.'],
  ['当前环境不支持全屏。','Full screen is unavailable on this device.'],
  ['无法启动三维预览','Cannot start 3D preview'],
  ['请确认当前设备支持 WebGL 2，浏览器或 WebView2 硬件加速可用。','This viewer needs WebGL 2. Check hardware acceleration in your browser or WebView.'],
  ['截图生成失败。','Could not create the screenshot.'],
  ['图形设备暂停，正在等待恢复。','Waiting for the graphics device to recover.'],
  ['没有可显示的几何尺寸。','No geometry with a usable size was found.'],
  ['此模型超过 80 万个三角面，已保留当前显示方式。可使用线框快速查看。','Edges are disabled above 800,000 triangles. Try Wireframe.'],
  ['工程图 · 内嵌二维预览，分辨率取决于源文件','Drawing · Embedded image at the saved resolution'],
  ['文件缺少三维显示数据，当前仅为二维缩略图','No saved 3D mesh. Showing the embedded thumbnail.'],
  ['内嵌预览图损坏，请换用 eDrawings 打开。','Damaged preview image. Try opening in eDrawings.'],
  ['未找到匹配的零件','No matching parts'],['二维缩略图','2D thumbnail'],['图页','Sheet'],
  ['请先完成上一次保存。','Finish the previous save first.'],['文件已保存。','File saved.'],
  ['保存失败，请检查存储空间后重试。','Could not save. Check available storage and try again.'],
  ['无法保存，请尝试导出较小的模型。','Could not save. Try exporting a smaller model.']
])

const errors=new Map([
  ['本地解析线程未能启动。请使用新版 Edge、Chrome 或 Windows 版。','The import worker could not start. Use a recent Edge, Chrome or the Windows app.'],
  ['模型传输失败，可能超出当前设备的可用内存。','Model transfer failed. Your device may be low on memory.'],
  ['无法加载内置 CAD 内核。','Could not load the embedded CAD engine.'],
  ['无效的本地文件标识。','Invalid local file reference.'],
  ['无法读取所选文件，可能已移动或被锁定。','Cannot read the selected file. It may have moved or be locked.'],
  ['文件在读取时发生变化，请重新打开。','The file changed while reading. Open it again.'],
  ['解析失败。文件可能损坏、过大，或使用了尚未支持的编码。','Cannot read the model. It may be corrupt, too large or encoded in an unsupported format.'],
  ['不支持此格式。请选择 SolidWorks、STEP、IGES、BREP、STL、OBJ 或 GLB 文件。','Unsupported format. Choose a SOLIDWORKS, STEP, IGES, BREP, STL, OBJ or GLB file.'],
  ['文件为空，请检查文件是否已完整保存。','The file is empty. Check that it was fully saved.'],
  ['不支持此文件格式。','Unsupported file format.'],
  ['STL 三角面超过上限。请降低导出精度。','Too many STL triangles. Export at a lower resolution.'],
  ['STL 数据长度与三角面数量不符。','The STL file length does not match its triangle count.'],
  ['STL 三角面数据不完整或过多。','Incomplete or excessive STL triangle data.'],
  ['STL 三角面数据不完整。','Incomplete STL triangle data.'],
  ['OBJ 顶点引用无效。','Invalid OBJ vertex reference.'],
  ['OBJ 网格过大。请使用二进制 STL 或 GLB。','OBJ mesh too large. Try binary STL or GLB.'],
  ['显示网格，不读取外部贴图或材质文件。','Only geometry is shown. External textures and materials are ignored.'],
  ['未找到 STEP 文件头。请检查文件是否完整，压缩包请先解压。','Missing STEP header. Check the file and extract any archive first.'],
  ['曲面细分后网格过大，请在设置里切换到快速模式。','The tessellated mesh is too large. Choose Fast in Settings.'],
  ['工程图没有可用的内嵌图页。请用本机 eDrawings 打开。','No embedded drawing sheets. Try a local copy of eDrawings.'],
  ['缺少可用的装配体显示网格。请同时选择装配文件和引用的零件，或另存为 STEP。','No usable assembly mesh. Select the assembly and its referenced parts together, or export STEP.'],
  ['零件未保存显示网格。可用 eDrawings 打开，或在 SolidWorks 中另存为 STEP。','No saved part mesh. Open it in eDrawings or export STEP from SOLIDWORKS.'],
  ['文件内没有可供预览的三角网格。','No triangle mesh to display.'],
  ['零件数量过多，请打开轻量配置。','Too many parts. Open a simplified configuration.'],
  ['模型包含不完整的网格。','The model contains an incomplete mesh.'],
  ['模型顶点坐标无效。','Invalid vertex coordinates.'],['组件位置无效。','Invalid component placement.'],
  ['模型顶点索引超出范围。','A vertex index is out of range.'],
  ['GLB 格式不完整，仅支持内嵌静态三角网格的 GLB 2.0。','Invalid GLB. Use GLB 2.0 with embedded static triangle meshes.'],
  ['此 GLB 使用了不支持的压缩或扩展。请导出不带压缩的 GLB。','Unsupported GLB compression or extension. Export an uncompressed GLB.'],
  ['GLB 网格过大，无法轻量预览。','The GLB mesh is too large to preview.'],
  ['请至少显示一个零件。','Show at least one part.'],
  ['未显示线和点。','Lines and points are omitted.'],
  ['仅显示材质底色，不含贴图。','Only material base colours are shown. Textures are omitted.'],
  ['未显示线和点。仅显示材质底色，不含贴图。','Lines, points and textures are omitted. Only base colours are shown.'],
  ['SolidWorks 显示数据过大','SOLIDWORKS display data is too large.'],
  ['SolidWorks 数据块不完整','Incomplete SOLIDWORKS data block.'],
  ['SolidWorks 文件校验失败，可能未保存完整','SOLIDWORKS checksum verification failed. The file may be incomplete.'],
  ['SolidWorks 文件块过多','Too many SOLIDWORKS file blocks.'],
  ['SolidWorks 显示数据超出预览上限','SOLIDWORKS display data exceeds the preview limit.'],
  ['模型三角面过多，请使用轻化模型','Too many triangles. Use a simplified model.'],
  ['嵌套装配层数超出限制','Assembly nesting is too deep.'],
  ['装配实例过多，请使用轻化装配','Too many component instances. Use a simplified assembly.'],
  ['装配体过大，请精简显示配置','Assembly too large. Simplify the display configuration.'],
  ['不是可识别的 SolidWorks 文件，或文件已损坏','This SOLIDWORKS file is unrecognised or damaged.']
])

export function t(key){
  if(!english||!key)return key
  const exact=messages.get(key)??errors.get(key)
  if(exact!==undefined)return exact
  // Variable parts below come only from our readers, never from CAD labels.
  let m=/^文件超过当前设备的 (\d+) MB/.exec(key)
  if(m)return 'Preview limit on this device: '+m[1]+' MB. Simplify the assembly or use a smaller mesh.'
  m=/^(STEP|BREP|IGES) 解析失败/.exec(key)
  if(m)return 'Cannot read '+m[1]+'. The file may be incomplete, too large or contain unsupported geometry.'
  m=/^未从 (STEP|BREP|IGES) 中读出/.exec(key)
  if(m)return 'No '+m[1]+' surfaces or solids found. Export a self-contained STEP assembly.'
  return key
}

// Capture the original static nodes once, before any user file is loaded.
// Dynamic UI is rendered by its owning widget on a language change.
export function bindLabels(){
  const labels=[]
  for(const el of document.body.querySelectorAll('[title],[aria-label],[placeholder],[alt]')){
    for(const key of ['title','aria-label','placeholder','alt']){
      const text=el.getAttribute(key)
      if(text&&messages.has(text))labels.push(()=>el.setAttribute(key,t(text)))
    }
  }
  const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
  while(walk.nextNode()){
    const node=walk.currentNode
    if(node.parentElement.matches('script,style,noscript,#fileTitle'))continue
    const text=node.data.trim()
    if(messages.has(text))labels.push(()=>{node.data=t(text)})
  }
  return ()=>labels.forEach(fn=>fn())
}

const demoNames=new Map([
  ['行星减速器','Planetary gearbox'],['减速器壳体','Housing'],['圆筒机座','Housing barrel'],
  ['后安装法兰','Rear mounting flange'],['安装孔衬套','Mounting bush'],['散热环','Cooling fin'],
  ['定位环','Locating ring'],['前盖密封圈','Front cover seal'],['前法兰','Front flange'],
  ['法兰精加工面','Flange face'],['前端止口','Front pilot'],['内齿圈','Ring gear'],
  ['内齿圈车削面','Ring gear face'],['行星架与输出轴','Carrier and output shaft'],
  ['行星架','Planet carrier'],['后轴承座','Rear bearing housing'],['后轴承密封圈','Rear bearing seal'],
  ['输出轴套','Output sleeve'],['空心输出轴','Hollow output shaft'],['太阳轮与输入轴','Sun gear and input shaft'],
  ['太阳轮','Sun gear'],['太阳轮轴肩','Sun gear shoulder'],['止动环','Retaining ring'],['输入轴','Input shaft'],
  ['轴孔','Shaft bore'],['行星轮组','Planet set'],['行星齿轮','Planet gear'],['轮缘','Gear rim'],
  ['轴承外圈','Bearing outer race'],['铜衬套','Bronze bush'],['内六角销轴','Socket pin'],
  ['销轴内孔','Pin bore'],['法兰紧固件','Flange fasteners'],['内六角螺钉','Socket head screw'],
  ['垫圈','Washer'],['螺杆','Screw shank']
])
export const demoName=name=>english?name.replace(/^[\u4e00-\u9fff]+/,k=>demoNames.get(k)||k):name
export const generatedName=name=>english?name.replace(/^实体 /,'Body ').replace(/^网格 /,'Mesh ').replace(/^零件$/,'Part'):name
