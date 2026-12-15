'use strict';
function chunk(id,body,n=body.length,{pad=true}={}){
 const header=Buffer.alloc(8);header.write(id,0,'ascii');header.writeUInt32LE(n,4);
 return Buffer.concat([header,body,Buffer.alloc(pad?body.length%2:0)]);
}
function wave(chunks,riffSize){
 const body=Buffer.concat(chunks),header=Buffer.alloc(12);
 header.write('RIFF',0,'ascii');header.writeUInt32LE(riffSize??(body.length+4),4);header.write('WAVE',8,'ascii');
 return Buffer.concat([header,body]);
}
function pcm({tag=1,align=6,sampleRate=48000,rate=sampleRate*6}={}){
 const b=Buffer.alloc(16);b.writeUInt16LE(tag,0);b.writeUInt16LE(2,2);b.writeUInt32LE(sampleRate,4);b.writeUInt32LE(rate,8);b.writeUInt16LE(align,12);b.writeUInt16LE(24,14);
 return chunk('fmt ',b);
}
function sample(){return wave([chunk('JUNK',Buffer.from('abc')),pcm(),chunk('data',Buffer.alloc(6))]);}
function speakerSample(mask,{guid=1,extension=22}={}){
 const format=Buffer.alloc(40),bits=guid===3?32:16,align=6*bits/8;
 format.writeUInt16LE(0xfffe,0);format.writeUInt16LE(6,2);format.writeUInt32LE(48000,4);
 format.writeUInt32LE(48000*align,8);format.writeUInt16LE(align,12);format.writeUInt16LE(bits,14);
 format.writeUInt16LE(extension,16);format.writeUInt16LE(bits,18);format.writeUInt32LE(mask,20);
 format.writeUInt32LE(guid,24);format.writeUInt32LE(0x00100000,28);format.writeUInt32LE(0xaa000080,32);format.writeUInt32LE(0x719b3800,36);
 return wave([chunk('JUNK',Buffer.from('abc')),chunk('fmt ',format),chunk('data',Buffer.alloc(align*12))]);
}
function bwfSample({sampleRate=48000,time=172800000n,tail=false,length=602,version=1,duplicate=false}={}){
 const body=Buffer.alloc(length);
 if(length>=348){body.writeBigUInt64LE(time??0n,338);body.writeUInt16LE(version,346);}
 const meta=time===null?[]:Array.from({length:duplicate?2:1},()=>chunk('bext',body));
 const data=chunk('data',Buffer.alloc(6));
 return wave([pcm({sampleRate}),...(tail?[data,...meta]:[...meta,data])]);
}
function padCases(){
 // One 8-bit mono PCM sample at 8 kHz. RIFF size excludes the first 8 bytes.
 const fmt=chunk('fmt ',Buffer.from([1,0,1,0,64,31,0,0,64,31,0,0,1,0,8,0]));
 const data=chunk('data',Buffer.from([128]));
 const padded=wave([fmt,data]);
 const missing=wave([fmt,data.subarray(0,-1)]);
 return {missing,outside:Buffer.concat([missing,Buffer.alloc(1)]),padded};
}
// Reproduce FFmpeg 7.0.2 bitexact mono 8 kHz, 100 ms of 16-bit silence.
function streamCases(){
 const fmt=chunk('fmt ',Buffer.from([1,0,1,0,64,31,0,0,128,62,0,0,2,0,16,0]));
 const data=Buffer.alloc(1600);
 const finalized=wave([fmt,chunk('data',data)]);
 return {piped:wave([fmt,chunk('data',data,0xffffffff)],0xffffffff),
   finalized,cut:finalized.subarray(0,-2)};
}
function headerCases(){
 const fmt=streamCases().finalized.subarray(12,36),samples=Buffer.alloc(4);
 const control=wave([fmt,chunk('data',samples)]);
 const overrun=Buffer.from(control);overrun.writeUInt32LE(16,40);
 const short=wave([chunk('fmt ',fmt.subarray(8,20)),chunk('data',samples)]);
 return {control,overrun,short};
}
module.exports={headerCases,streamCases,padCases,wave,chunk,pcm,sample,speakerSample,bwfSample};
