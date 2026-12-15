'use strict';
const {deflateSync}=require('node:zlib');
function chunk(type,data){
  const bytes=Buffer.concat([Buffer.from(type),data]),out=Buffer.alloc(bytes.length+8);
  let crc=-1;
  for(const byte of bytes){crc^=byte;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  out.writeUInt32BE(data.length);
  bytes.copy(out,4);out.writeUInt32BE((crc^-1)>>>0,out.length-4);
  return out;
}
module.exports=function(width=825,height=510,alpha=false,trns=false,control=false){
  const ihdr=Buffer.alloc(13),channels=alpha?4:3;
  ihdr.writeUInt32BE(width,0);ihdr.writeUInt32BE(height,4);ihdr[8]=8;ihdr[9]=alpha?6:2;
  const row=Buffer.alloc(1+width*channels,90);row[0]=0;
  if(control&&alpha)for(let i=4;i<row.length;i+=4)row[i]=255;
  const pixels=Buffer.alloc(row.length*height);
  for(let y=0;y<height;y++)row.copy(pixels,y*row.length);
  return Buffer.concat([Buffer.from('89504E470D0A1A0A','hex'),chunk('IHDR',ihdr),
    ...(control?[chunk('kiTt',Buffer.alloc(0))]:[]),
    ...(trns?[chunk('tRNS',Buffer.alloc(6))]:[]),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
};
