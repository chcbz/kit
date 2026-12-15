'use strict';
const {crc}=require('./ogg-opus-local.js');
function page(seq,flags,granule,packets){
 const h=Buffer.alloc(27+packets.length);
 h.write('OggS');h[5]=flags;h.writeBigInt64LE(BigInt(granule),6);
 h.writeUInt32LE(424242,14);h.writeUInt32LE(seq,18);h[26]=packets.length;
 packets.forEach((b,i)=>{h[27+i]=b.length;});
 const buf=Buffer.concat([h,...packets]);
 buf.writeUInt32LE(crc(buf,0,buf.length),22);
 return buf;
}
function fixture(){
 const head=Buffer.alloc(19);head.write('OpusHead');head[8]=1;head[9]=1;
 head.writeUInt16LE(11971,10);head.writeUInt32LE(48000,12);
 const tags=Buffer.alloc(19);tags.write('OpusTags');tags.writeUInt32LE(3,8);tags.write('Kit',12);
 // 63 20-ms silence packets; 60480 - 11971 pre-skip - 509 end trim = 48000.
 return Buffer.concat([page(0,2,0,[head]),page(1,0,0,[tags]),
   page(2,4,59971,Array(63).fill(Buffer.from([0xf8,0xff,0xfe])))]);
}
module.exports={page,fixture};
