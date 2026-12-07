'use strict';
// Metadata-only ISO BMFF specimens, deliberately not playable.
function box(type,...parts){
 const len=8+parts.reduce((n,b)=>n+b.length,0),head=Buffer.alloc(8);
 head.writeUInt32BE(len);head.write(type,4,'ascii');
 return Buffer.concat([head,...parts],len);
}
function number(type,value,version){
 const len={mvhd:[100,112],tkhd:[84,96],mdhd:[24,36]}[type][version];
 const b=Buffer.alloc(len);b[0]=version;
 b.writeUInt32BE(value,version?20:12);
 return box(type,b);
}
function list(rows,version,rate){
 const step=version?20:12,b=Buffer.alloc(8+rows.length*step);
 b[0]=version;b.writeUInt32BE(rows.length,4);
 rows.forEach(([d,t],i)=>{
  const at=8+i*step;
  if(version){b.writeBigUInt64BE(BigInt(d),at);b.writeBigInt64BE(BigInt(t),at+8);}
  else{b.writeUInt32BE(Number(d),at);b.writeInt32BE(Number(t),at+4);}
  b.writeUInt32BE(rate,at+step-4);
 });
 return box('elst',b);
}
function track({id,kind,scale,version,rows,rate=0x10000}){
 const h=Buffer.alloc(24);h.write(kind,8,'ascii');
 return box('trak',number('tkhd',id,version),
  ...(rows?[box('edts',list(rows,version,rate))]:[]),
  box('mdia',number('mdhd',scale,version),box('hdlr',h)));
}
function fixture({rate=0x10000,version=0,rows=[[3000,-1],[5000,24000]],audio=true,mediaBytes=0}={}){
 const tracks=[track({id:7,kind:'vide',scale:48000,version,rows,rate})];
 if(audio)tracks.push(track({id:10,kind:'soun',scale:44100,version:0}));
 return Buffer.concat([box('ftyp',Buffer.from('isom\0\0\0\0isom')),box('mdat',Buffer.alloc(mediaBytes,0x58)),
  box('moov',number('mvhd',1000,version),...tracks)]);
}
module.exports={fixture,box};
