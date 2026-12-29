// This adapter is present only in the APK's private document. Plain HTML
// and Windows keep using normal browser downloads.
export const android=location.origin==='https://appassets.androidplatform.net'?window.LookAndroid:null
let pending=null
const block=128*1024

function encode(chunk){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result.split(',')[1])
    reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(chunk)
  })
}

export function saveAndroid(blob,name,notify){
  if(pending){notify('请先完成上一次保存。');return}
  pending=blob
  window.lookSave=async chosen=>{
    if(!pending)return
    if(!chosen){pending=null;delete window.lookSave;return}
    try{
      for(let i=0;i<blob.size;i+=block){
        const bytes=await encode(blob.slice(i,i+block))
        if(!android.write(bytes))throw Error()
      }
      if(!android.finish())throw Error()
      notify('文件已保存。')
    }catch{
      android.finish()
      notify('保存失败，请检查存储空间后重试。')
    }finally{
      pending=null
      delete window.lookSave
    }
  }
  if(!android.begin(name,blob.size)){
    pending=null
    delete window.lookSave
    notify('无法保存，请尝试导出较小的模型。')
  }
}
