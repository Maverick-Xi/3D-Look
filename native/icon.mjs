// Small ICO generator for the three faces of the 3D Look mark.
import fs from 'node:fs'
const sizes=[16,24,32,48,64,128]
const mark=[
  [[96,155,255],[[20,1.52],[36.3,10.1],[27.1,15.2],[20,11.1],[12.8,15.2],[3.7,10.1]]],
  [[41,109,242],[[3,12.4],[12,17.5],[12,25.6],[19,29.6],[19,38.8],[3,29.7]]],
  [[18,72,201],[[21,38.8],[37,29.7],[37,12.4],[28,17.5],[28,25.6],[21,29.6]]],
  [[55,122,255],[[20,14],[25.4,17.1],[25.4,23.3],[20,26.4],[14.6,23.3],[14.6,17.1]]]
]
function inside(points,x,y){
  let hit=false
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [x1,y1]=points[i],[x2,y2]=points[j]
    if((y1>y)!==(y2>y)&&x<((x2-x1)*(y-y1)/(y2-y1)+x1))hit=!hit
  }
  return hit
}
const head=Buffer.alloc(6+sizes.length*16)
head[2]=1;head[4]=sizes.length
const chunks=[head]
let offset=head.length
for(const [i,s] of sizes.entries()){
  const buf=Buffer.alloc(40+s*(4*s+4*Math.ceil(s/32)))
  buf.writeUInt32LE(40);buf.writeUInt32LE(s,4);buf.writeUInt32LE(s*2,8)
  buf.writeUInt16LE(1,12);buf.writeUInt16LE(32,14)
  for(let y=0;y<s;y++)for(let x=0;x<s;x++){
    let r=0,g=0,b=0,a=0
    for(let u=.125;u<1;u+=.25)for(let v=.125;v<1;v+=.25){
      const found=mark.find(([,p])=>inside(p,40*(x+u)/s,40*(y+v)/s))
      if(found){r+=found[0][0];g+=found[0][1];b+=found[0][2];a++}
    }
    if(a)buf.set([b/a,g/a,r/a,Math.round(255*a/16)],40+4*((s-1-y)*s+x))
  }
  const j=6+i*16
  head[j]=head[j+1]=s;head[j+4]=1;head[j+6]=32
  head.writeUInt32LE(buf.length,j+8);head.writeUInt32LE(offset,j+12)
  offset+=buf.length
  chunks.push(buf)
}
fs.writeFileSync('build/look.ico',Buffer.concat(chunks))
