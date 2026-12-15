'use strict';
(() => {
 const slot=0xffffffff;
 async function read(file,canceled=()=>false,pcm=false){
  const physical=file.size;
  if(!Number.isSafeInteger(physical)||physical<12||physical>slot+8)throw Error('Choose a classic RIFF/WAVE file between 12 bytes and the 32-bit RIFF limit.');
  async function bytes(at,n){
   if(canceled())throw Error('Local read canceled.');
   if(at<0||at+n>physical)throw Error('Incomplete WAV header.');
   const b=new DataView(await file.slice(at,at+n).arrayBuffer());
   if(b.byteLength!==n||canceled())throw Error('Local WAV read canceled or incomplete.');
   return b;
  }
  const h=await bytes(0,12);
  if(h.getUint32(0)!==0x52494646||h.getUint32(8)!==0x57415645)throw Error('Only little-endian RIFF/WAVE is supported, not RF64, BW64 or RIFX.');
  const riff=h.getUint32(4,true),riffEnd=riff===slot?null:riff+8;
  const result={physical,riffEnd,data:null,available:null,flags:[]};
  const bwfMode=pcm==='bwf';
  const add=code=>{if(!result.flags.includes(code))result.flags.push(code);};
  if(riffEnd===null)add('riff_size_placeholder');
  if(riffEnd!==null&&riffEnd<12){add('riff_header_too_short');return {result,format:null};}
  if(riffEnd>physical)add('riff_extends_past_file');
  if(riffEnd!==null&&riffEnd<physical)add('trailing_outside_riff');
  const boundary=Math.min(physical,riffEnd??physical);
  let at=12,seenData=false,format=null,fmtCount=0,walked=0,bext=null,bextCount=0;
  while(at<boundary){
   if(++walked>1024){add('walk_capped');break;}
   if(at+8>boundary){add('short_chunk_header');break;}
   const chunk=await bytes(at,8),kind=chunk.getUint32(0),n=chunk.getUint32(4,true),start=at+8,data=kind===0x64617461;
   // Header-only mode does not inspect format payloads. Report when a
   // conventional 16-byte PCM header would cross its own declared extent.
   if(!pcm&&kind===0x666d7420){
    if(++fmtCount>1)add('duplicate_fmt');
    if(n<16)add('short_fmt');
   }
   if(data){
    if(!pcm&&!fmtCount)add('data_before_fmt');
    if(seenData){add('duplicate_data');result.data=result.available=null;break;}
    seenData=true;
    if(n!==slot){result.data=n;result.available=Math.min(n,boundary-start);}
   }
   if(n===slot){add(data?'data_size_placeholder':'chunk_size_placeholder');break;}
   const end=start+n,padded=end+(n%2);
   if(riffEnd!==null&&end>riffEnd)add('chunk_crosses_riff');
   if(end>physical)add('chunk_crosses_eof');
   if(end>boundary)break;
   if(padded>boundary){add('missing_chunk_pad');break;}
   if(bwfMode&&kind===0x62657874){
    if(++bextCount>1)add('duplicate_bext');
    else if(n<602)add('short_bext');
    else{
     const b=await bytes(start+338,10);
     if(b.getUint16(8,true)>2)add('unknown_bext_version');
     else bext={time:b.getBigUint64(0,true).toString(),position:seenData?'after data':'before data'};
    }
   }
   if(pcm&&kind===0x666d7420){
    fmtCount++;
    if(fmtCount===1&&n>=16&&!seenData){
     const f=await bytes(start,16),tag=f.getUint16(0,true),bits=f.getUint16(14,true);
     if(bwfMode){
      const rate=f.getUint32(4,true);
      if(rate>0)format={rate};
     }
     else if(pcm==='speaker'&&tag===0xfffe&&n>=40&&f.getUint16(2,true)>0){
      const x=await bytes(start+16,24),more=x.getUint16(0,true),guid=x.getUint32(8,true);
      if(more>=22&&18+more<=n&&[1,3].includes(guid)&&x.getUint32(12,true)===0x00100000&&
         x.getUint32(16,true)===0xaa000080&&x.getUint32(20,true)===0x719b3800)
       format={channels:f.getUint16(2,true),mask:x.getUint32(4,true),sampleFormat:guid===1?'PCM':'IEEE float'};
     }else if(pcm!=='speaker'&&tag===1&&[8,16,24,32].includes(bits)&&f.getUint16(2,true)>0&&f.getUint32(4,true)>0)
      format={channels:f.getUint16(2,true),rate:f.getUint32(4,true),bits,align:f.getUint16(12,true),byteRate:f.getUint32(8,true)};
    }
   }
   at=padded;
  }
  if(!seenData)add('missing_data');
  return {result,format:fmtCount===1?format:null,...(bwfMode?{bext}: {})};
 }
 globalThis.KitWavRiff={read};
 if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.KitWavRiff;
})();
