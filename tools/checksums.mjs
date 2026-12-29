import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'

const files=['3D-Look.exe','3D-Look.html','3D-Look-preview.apk']
const text=files.map(name=>{
  const file=readFileSync(new URL('../dist/'+name,import.meta.url))
  const digest=createHash('sha256').update(file).digest('hex')
  console.log(name,(file.length/1048576).toFixed(2)+' MiB',digest)
  return digest+'  '+name+'\n'
}).join('')
writeFileSync(new URL('../dist/SHA256SUMS.txt',import.meta.url),text)
