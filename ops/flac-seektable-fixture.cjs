'use strict';

// Metadata-only teaching clips. No frame bytes or third-party audio.
function fixture(points, total=9000n){
  const header=Buffer.alloc(42);
  header.write('fLaC');
  header[4]=points===null?0x80:0;
  header[7]=34;
  header.writeUInt16BE(4096,8);
  header.writeUInt16BE(4096,10);
  header.writeBigUInt64BE((44100n<<44n)|(15n<<36n)|total,18);
  if(points===null)return header;
  const table=Buffer.alloc(4+points.length*18);
  table[0]=0x83;
  table.writeUIntBE(points.length*18,1,3);
  points.forEach((point,i)=>table.writeBigUInt64BE(point,4+i*18));
  return Buffer.concat([header,table]);
}
const end=0xffffffffffffffffn;
module.exports={fixture,duplicate:()=>fixture([0n,4096n,4096n,end]),ordered:()=>fixture([0n,4096n,8192n,end])};
