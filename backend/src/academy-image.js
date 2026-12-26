const sharp=require('sharp')
const limitInputPixels=52000000

async function academyImage(bytes,kind){
 if(!Buffer.isBuffer(bytes)||!bytes.length)throw Error('Missing image')
 let img=sharp(bytes,{limitInputPixels,pages:1})
 // HEVC-encoded iPhone images are not supported in standard Sharp binaries.
 if(bytes.toString('ascii',4,8)==='ftyp'&&/^(heic|heix|hevc|hevx|mif1|msf1)$/.test(bytes.toString('ascii',8,12))){
  const images=await require('heic-decode').all({buffer:bytes})
  try{
   const {width,height}=images[0]
   if(width*height>24000000)throw Error('HEIC dimensions')
   const {data}=await images[0].decode()
   img=sharp(data,{raw:{width,height,channels:4}})
  }finally{images.dispose()}
 }
 const meta=await img.metadata()
 if(!['raw','jpeg','png','webp','heif','tiff','gif','svg','jp2','jxl'].includes(meta.format))throw Error('Unsupported image')
 const edge=kind==='qr'?1120:kind==='proof'?1720:1440
 const resized=img.rotate().resize({width:edge,height:edge,fit:'inside',withoutEnlargement:true})
 // Keep text and QR edges intact. Metadata is stripped by default.
 return resized.webp({quality:kind==='qr'?94:kind==='proof'?85:76,effort:4,smartSubsample:true}).toBuffer()
}
module.exports=academyImage
