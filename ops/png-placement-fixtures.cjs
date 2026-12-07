'use strict';
const {deflateSync}=require('node:zlib');
function chunk(type,payload){
 const out=Buffer.alloc(12+payload.length);
 out.writeUInt32BE(payload.length);out.write(type,4);payload.copy(out,8);
 let c=-1;
 for(const b of out.subarray(4,-4)){
  c^=b;
  for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);
 }
 out.writeUInt32BE((c^-1)>>>0,out.length-4);
 return out;
}
function png(unit,width=100,height=100){
 const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;
 const pixels=Buffer.alloc((width+1)*height);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)pixels[y*(width+1)+x+1]=(x%20<10)===(y%20<10)?48:208;
 const phys=Buffer.alloc(9);phys.writeUInt32BE(10000);phys.writeUInt32BE(5000,4);phys[8]=unit??0;
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
  ...(unit===null?[]:[chunk('pHYs',phys)]),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
}
module.exports={png,chunk};
