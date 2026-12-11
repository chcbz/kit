'use strict';
// Metadata-only ISO BMFF specimens, deliberately not playable.
function box(type,...parts){
 const len=8+parts.reduce((n,b)=>n+b.length,0),head=Buffer.alloc(8);
 head.writeUInt32BE(len);head.write(type,4,'ascii');
 return Buffer.concat([head,...parts],len);
}
function number(type,value,version,duration){
 const len={mvhd:[100,112],tkhd:[84,96],mdhd:[24,36]}[type][version];
 const b=Buffer.alloc(len);b[0]=version;
 b.writeUInt32BE(value,version?20:12);
 if(duration!==undefined){
  const offset=(version?24:16)+(type==='tkhd'?4:0);
  if(version)b.writeBigUInt64BE(BigInt(duration),offset);
  else b.writeUInt32BE(duration,offset);
 }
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
function track({id,kind,scale,version,rows,rate=0x10000,mediaDuration,movieDuration}){
 const h=Buffer.alloc(24);h.write(kind,8,'ascii');
 return box('trak',number('tkhd',id,version,movieDuration),
  ...(rows?[box('edts',list(rows,version,rate))]:[]),
  box('mdia',number('mdhd',scale,version,mediaDuration),box('hdlr',h)));
}
function fixture({rate=0x10000,version=0,rows=[[3000,-1],[5000,24000]],audio=true,mediaBytes=0,mediaDuration,movieDuration}={}){
 const tracks=[track({id:7,kind:'vide',scale:48000,version,rows,rate,mediaDuration,movieDuration})];
 if(audio)tracks.push(track({id:10,kind:'soun',scale:44100,version:0}));
 return Buffer.concat([box('ftyp',Buffer.from('isom\0\0\0\0isom')),box('mdat',Buffer.alloc(mediaBytes,0x58)),
  box('moov',number('mvhd',1000,version,movieDuration),...tracks)]);
}
module.exports={fixture,box};
if(require.main===module){
 const fs=require('node:fs'),path=require('node:path');
 if(process.argv.length!==3)throw Error('Usage: node ops/mp4-edit-list-fixture.cjs EXISTING_OUTPUT_DIRECTORY');
 const output=path.resolve(process.argv[2]);
 for(const [name,rows] of [['leading-gap.mp4',[[3000,-1],[5000,24000]]],['no-gap.mp4',[[5000,24000]]]])
  fs.writeFileSync(path.join(output,name),fixture({rows,audio:false,mediaDuration:4320123,movieDuration:rows.reduce((n,[span])=>n+span,0)}),{flag:'wx'});
}
