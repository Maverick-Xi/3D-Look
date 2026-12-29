// The only supported inputs. Importers always receive bytes, never arbitrary URLs.
export const SW = ['sldprt','sldasm','slddrw']
export const CAD = ['step','stp','p21','igs','iges','brep','brp']
export const MESH = ['stl','obj','glb']
export const FORMATS = [...SW,...CAD,...MESH]
export const ext = s => String(s).split('.').pop().toLowerCase()
export const titleOf = s => String(s).replace(/\.[^.]+$/,'')
export const clean = s => String(s||'').replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,240)
export function sizeOf(n){
  return n<1024 ? n+' B' : n<1048576 ? (n/1024).toFixed(n<10240?1:0)+' KB' : (n/1048576).toFixed(n<10485760?2:1)+' MB'
}
export const mm = n => Number(n.toFixed(Math.abs(n)<1?3:2)).toLocaleString('zh-CN',{maximumFractionDigits:3})
export const srgbToLinear = v => v<=.04045?v/12.92:((v+.055)/1.055)**2.4
export const linearToSrgb = v => v<=.0031308 ? 12.92*v : 1.055*Math.pow(v,1/2.4)-.055
export const normalColor = [0.67,0.73,0.81]
export function chooseFile(files) {
  // An assembly is the document, the supplied parts are its optional local reference set.
  return files.find(f=>ext(f.name)==='sldasm') || files.find(f=>FORMATS.includes(ext(f.name))) || files[0]
}
export function checkLimit(file,mobile){
  const kind=ext(file.name)
  if(!FORMATS.includes(kind)) throw Error('不支持此格式。请选择 SolidWorks、STEP、IGES、BREP、STL、OBJ 或 GLB 文件。')
  if(!file.size) throw Error('文件为空，请检查文件是否已完整保存。')
  const max=CAD.includes(kind)?(mobile?48:170):mobile?120:420
  if(file.size>max*1048576) throw Error('文件超过当前设备的 '+max+' MB 预览上限。请先精简装配，或换用轻量网格。')
}
