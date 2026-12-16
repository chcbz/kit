(() => {
'use strict';
const flac='https://www.rfc-editor.org/rfc/rfc9639.html';
const opus='https://www.rfc-editor.org/rfc/rfc7845.html';
const f=(key,label,value,type='text')=>[key,label,value,type];
const uint64=18446744073709551615n;
function streamInfoAudioField(value,label){
  const raw=String(value??''),hex=raw.replace(/[ \t\r\n]/g,'');
  if(raw.length>100||!/^[0-9a-f]{16}$/i.test(hex))throw Error(label+': paste exactly eight paired hex bytes from the STREAMINFO payload.');
  const bits=BigInt('0x'+hex);
  return [bits>>44n,1n+(bits>>41n&7n),1n+(bits>>36n&31n),bits&68719476735n];
}
async function flacPrefix(file,end){
  if(file.size<42)throw Error('A native FLAC needs a complete first STREAMINFO block (42 bytes including the marker and header).');
  let head;
  try{head=new Uint8Array(await file.slice(0,end).arrayBuffer());}
  catch{throw Error('Could not read the local FLAC header.');}
  if(head.length!==end||String.fromCharCode(...head.subarray(0,4))!=='fLaC')
    throw Error('Choose native FLAC starting with fLaC. Ogg FLAC and ID3-prefixed files are not supported.');
  if((head[4]&0x7f)!==0||head[5]!==0||head[6]!==0||head[7]!==34)
    throw Error('Expected the first metadata block to be 34-byte STREAMINFO.');
  return head;
}
const groupedHex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join(' ');
const flacStreamInfoFile=async file=>groupedHex((await flacPrefix(file,26)).subarray(18));
const flacStoredSignature=async file=>groupedHex((await flacPrefix(file,42)).subarray(26));
const flatHex=s=>String(s??'').replace(/[ \t\r\n]/g,'').toLowerCase();
const fictionalSignature='0123456789abcdef0123456789abcdef',zeroSignature='0'.repeat(32);
const fictionalRetagSignature='4f534c75916b39a1cc75669b0377c6f6';
const seekTableExample={total:'9000',points:['0','4096','4096',String(uint64)]};
const seekTableControl={total:'9000',points:['0','4096','8192',String(uint64)]};
const seekExampleSignatures=[seekTableExample,seekTableControl,...[808,809].map(n=>({...seekTableControl,frameSamples:[4096,4096,n,0]}))].map(value=>JSON.stringify(value));
const commentExamples=[[[0,34],[4,8],[1,9],[4,39]],[[0,34],[1,9],[4,39]],[[0,34],[4,40]],[[0,34],[4,73],[1,1026]],[[0,34],[4,73]],[[0,34],[4,73],[1,0]]].map(x=>JSON.stringify(x));
async function localFlacCommentLayout(file,canceled){
  const head=await flacPrefix(file,8);
  const blocks=[[0,34]];
  let offset=42,last=(head[4]&128)!==0;
  while(!last){
    if(canceled?.())throw Error('The file input changed.');
    if(blocks.length===257)throw Error('Stopped after 256 additional metadata headers. No complete result.');
    if(offset+4>file.size)throw Error('Incomplete FLAC metadata header before the final block.');
    const data=new Uint8Array(await file.slice(offset,offset+4).arrayBuffer());
    if(data.length!==4)throw Error('Could not read a complete FLAC metadata header.');
    const type=data[0]&127,length=data[1]*65536+data[2]*256+data[3];
    if(type===0||type===127)throw Error('Unexpected repeated STREAMINFO or invalid metadata type.');
    last=(data[0]&128)!==0;
    offset+=4+length;
    if(offset>file.size)throw Error('A declared FLAC metadata block runs past the file end.');
    blocks.push([type,length]);
  }
  return JSON.stringify(blocks);
}
function flacCommentReport(capture){
  let blocks;
  if(String(capture??'').length<=4200)try{blocks=JSON.parse(capture);}catch{}
  if(!Array.isArray(blocks)||!blocks.length||blocks.length>257||
     blocks.some((pair,i)=>!Array.isArray(pair)||pair.length!==2||!Number.isInteger(pair[0])||
       !Number.isInteger(pair[1])||pair[1]<0||pair[1]>0xffffff||
       (i===0?(pair[0]!==0||pair[1]!==34):(pair[0]<1||pair[0]>126))))
    throw Error('Open one native FLAC file or load the fictional example.');
  const positions=blocks.flatMap(([type],i)=>type===4?[i+1]:[]);
  let end=4,padding=0,comments=0,emptyPads=0;
  const padOffsets=[];
  const offsets=[];
  for(const [type,size] of blocks){
    if(type===4){comments+=size;offsets.push(end);}
    if(type===1){padOffsets.push(end);padding+=size;if(size===0)emptyPads++;}
    end+=4+size;
  }
  return ['Metadata blocks walked: '+blocks.length+'.','VORBIS_COMMENT blocks: '+positions.length+'.',
    ...(positions.length?['Metadata block positions: '+positions.join(', ')+'.']:[]),
    positions.length>1?'Finding: more than one VORBIS_COMMENT block. Receiver tag selection may differ.':
      positions.length===1?'One declared block. Tag contents were not validated.':'No declared VORBIS_COMMENT block. Absence is not a format fault.',
    ...(offsets.length?['Comment header byte offsets (zero-based): '+offsets.join(', ')+'.']:[]),
    'Comment payload: '+comments+' bytes. Padding payload: '+padding+' bytes.',
    'First byte after metadata: offset '+end+' (zero-based). No frame presence inferred.',
    ...(padOffsets.length?[
      'PADDING blocks: '+padOffsets.length+' ('+emptyPads+' empty). Header bytes: '+4*padOffsets.length+'. Total including payload: '+(4*padOffsets.length+padding)+' bytes.',
      'PADDING header byte offsets (zero-based): '+padOffsets.join(', ')+'.'
    ]:['No PADDING block. No padding header bytes.']),
    'Headers only. No tags or audio frames were read; no tags were changed.'].join('\n');
}
async function localSeekTable(file,canceled){
  const head=await flacPrefix(file,42);
  const [,,,total]=streamInfoAudioField(groupedHex(head.subarray(18,26)),'STREAMINFO');
  let offset=42,last=(head[4]&128)!==0,points=null,frameSamples;
  const read=async(start,size)=>{
    if(canceled?.())throw Error('The file input changed.');
    if(start+size>file.size)throw Error('A declared FLAC metadata block runs past the file end.');
    const bytes=await file.slice(start,start+size).arrayBuffer();
    if(bytes.byteLength!==size)throw Error('Could not read the complete FLAC metadata block.');
    return new DataView(bytes);
  };
  for(let count=0;!last;count++){
    if(count===256)throw Error('Stopped after 256 metadata block headers. No complete result.');
    const header=await read(offset,4),bits=header.getUint32(0),type=bits>>>24&127,size=bits&0xffffff;
    last=(bits>>>31)!==0;
    offset+=4;
    if(offset+size>file.size)throw Error('A declared FLAC metadata block runs past the file end.');
    if(type===0||type===127)throw Error('Unexpected repeated STREAMINFO or invalid metadata type.');
    if(type===3){
      if(points!==null)throw Error('More than one SEEKTABLE block. No single-table result.');
      if(size%18)throw Error('SEEKTABLE length is not a multiple of 18 bytes.');
      if(size/18>1000)throw Error('This checker supports up to 1,000 seek points.');
      const table=await read(offset,size);
      points=Array.from({length:size/18},(_,i)=>String(table.getBigUint64(i*18)));
      const counts=points.map((_,i)=>table.getUint16(i*18+16));
      if(counts.some(Boolean))frameSamples=counts;
    }
    offset+=size;
  }
  return {total:String(total),points,frameSamples};
}
function seekCapture(capture){
  let value;
  if(String(capture??'').length<=36000)try{value=JSON.parse(capture);}catch{}
  if(!value||typeof value.total!=='string'||!(value.points===null||Array.isArray(value.points)&&value.points.length<=1000&&value.points.every(p=>typeof p==='string')))
    throw Error('Open one native FLAC file or load the fictional example.');
  const counts=value.frameSamples;
  if(counts!==undefined&&(!Array.isArray(counts)||counts.length!==value.points?.length||
    !counts.every(n=>Number.isInteger(n)&&n>=0&&n<=65535)))
    throw Error('Expected one unsigned 16-bit frame sample count per seek point.');
  return {frameSamples:counts,total:number(value.total,'Declared total samples',0n,68719476735n),points:value.points?.map(p=>number(p,'Seek sample',0n,uint64))??null};
}
function seekReport(capture){
  const {total,points,frameSamples}=seekCapture(capture), notes=[];
  let prev=null,placeholder=0,real=0;
  const seen=new Map();
  points?.forEach((sample,index)=>{
    const row=index+1;
    if(sample===uint64){if(!placeholder)placeholder=row;return;}
    real++;
    if(seen.has(sample))notes.push('Point '+row+': duplicates point '+seen.get(sample)+'.');
    else seen.set(sample,row);
    if(prev!==null&&sample<prev)notes.push('Point '+row+': sample number decreases.');
    if(placeholder)notes.push('Point '+row+': real point follows a placeholder.');
    if(total!==0n&&sample>=total)notes.push('Point '+row+': sample is outside the declared stream.');
    else if(total!==0n&&frameSamples?.[index]){
      const excess=sample+BigInt(frameSamples[index])-total;
      if(excess>0n)notes.push('Point '+row+': target frame exceeds the declared stream by '+excess+' sample(s).');
    }
    prev=sample;
  });
  return [total===0n?'STREAMINFO total samples: unknown; bounds not checked.':'STREAMINFO total samples: '+total+'.',
    points===null?'No SEEKTABLE declared; absence is not a format fault.':'SEEKTABLE rows: '+points.length+'; real points: '+real+'; placeholders: '+(points.length-real)+'.',
    ...(points!==null?['Findings: '+notes.length+'.',...notes.slice(0,100),...(notes.length>100?['Showing the first 100 findings.']:[])]:[]),
    'Metadata only. Does not verify frame offsets, decoding or playback.'].join('\n');
}
function signature(value,label){
  const hex=flatHex(value);
  if(String(value??'').length>112||!/^[0-9a-f]{32}$/.test(hex))throw Error(label+': paste exactly 16 paired bytes of the STREAMINFO MD5 or open a native FLAC.');
  return hex;
}
function number(raw,label,min,max){
  const s=String(raw??'').trim();
  if(!/^\d{1,20}$/.test(s)||BigInt(s)<min||BigInt(s)>max)throw Error(label+' must be a whole number in '+min+'–'+max+'.');
  return BigInt(s);
}
function rows(raw){
  const s=String(raw??'');
  if(s.length>40000)throw Error('Paste up to 40,000 characters.');
  const a=s.split(/\r\n?|\n/).map((v,i)=>[v.trim(),i+1]).filter(([v])=>v);
  if(!a.length||a.length>1000)throw Error('Provide between 1 and 1,000 entries.');
  return a;
}
function millis(samples,rate){
  const n=(2n*samples*1000n+rate)/(2n*rate);
  return n/1000n+'.'+String(n%1000n).padStart(3,'0');
}
const wavExtentLabels={
 short_fmt:'The fmt chunk declares fewer than 16 bytes. Do not read a 16-byte PCM header across the chunk boundary.',
 duplicate_fmt:'Multiple top-level fmt chunks. The intended format is ambiguous.',
 data_before_fmt:'No fmt chunk was found before data. Do not assume a standard PCM layout.',
 riff_size_placeholder:'RIFF size is 0xFFFFFFFF; final form length is unknown.',riff_header_too_short:'RIFF declares less than the WAVE form type.',
 riff_extends_past_file:'RIFF end is past physical EOF.',trailing_outside_riff:'Physical bytes follow the declared RIFF end; they are not counted as audio.',
 short_chunk_header:'A complete next chunk header is not available inside both boundaries.',chunk_size_placeholder:'A non-data chunk has a placeholder length; cannot continue the walk.',
 data_size_placeholder:'The data length is 0xFFFFFFFF; audio length is unknown.',chunk_crosses_riff:'A declared chunk payload crosses the RIFF boundary.',
 chunk_crosses_eof:'A declared chunk payload extends past physical EOF.',missing_chunk_pad:'An odd-length chunk has no pad position within both boundaries.',
 duplicate_data:'Multiple top-level data chunks; this single-data check is inconclusive.',missing_data:'No top-level data chunk was found before the walk stopped.',walk_capped:'Stopped after 1,024 top-level chunks.'};
const wavHeaderCases={
 'fictional-header-control.wav':{physical:48,riffEnd:48,data:4,available:4,flags:[]},
 'fictional-header-overrun.wav':{physical:48,riffEnd:48,data:16,available:4,flags:['chunk_crosses_riff','chunk_crosses_eof']},
 'fictional-header-short.wav':{physical:44,riffEnd:44,data:4,available:4,flags:['short_fmt']}
};
const wavExample={physical:61,riffEnd:62,data:6,available:5,flags:['riff_extends_past_file','chunk_crosses_eof']};
const wavControl={physical:62,riffEnd:62,data:6,available:6,flags:[]};
const padExamples={
 missing:{physical:45,riffEnd:45,data:1,available:1,flags:['missing_chunk_pad']},
 outside:{physical:46,riffEnd:45,data:1,available:1,flags:['trailing_outside_riff','missing_chunk_pad']},
 padded:{physical:46,riffEnd:46,data:1,available:1,flags:[]}
};
const streamExamples={
 piped:{physical:1644,riffEnd:null,data:null,available:null,flags:['riff_size_placeholder','data_size_placeholder']},
 finalized:{physical:1644,riffEnd:1644,data:1600,available:1600,flags:[]},
 cut:{physical:1642,riffEnd:1644,data:1600,available:1598,flags:['riff_extends_past_file','chunk_crosses_eof']}
};
function wavCapture(capture){
 let a;try{a=JSON.parse(capture);}catch{}
 const n=x=>Number.isSafeInteger(x)&&x>=0&&x<=4294967303;
 if(!a||!n(a.physical)||a.physical<12||!(a.riffEnd===null||n(a.riffEnd))||
    !(a.data===null&&a.available===null||n(a.data)&&n(a.available)&&a.available<=Math.min(a.data,a.physical))||
    !Array.isArray(a.flags)||a.flags.length>13||new Set(a.flags).size!==a.flags.length||
    !a.flags.every(k=>Object.hasOwn(wavExtentLabels,k)))throw Error('Open one local RIFF/WAVE file or select the fictional example.');
 return a;
}
globalThis.KitPack=[
  {id:'wav-riff-data-extent-review',title:'WAV RIFF and data length check',zh:'WAV RIFF 与数据长度核对',
   desc:'Read one local RIFF/WAVE export. Compare the declared RIFF end and data chunk extent with the physical file, separating truncated bytes, missing padding and placeholder sizes. No audio bytes are read or decoded.',
   zhDesc:'本地核对 WAV 导出件的 RIFF 边界与 data 长度，区分实际截断、缺少对齐位及占位大小。不读取或解码音频载荷。',
   evidence:['https://learn.microsoft.com/en-us/windows/win32/xaudio2/resource-interchange-file-format--riff-','https://github.com/stemdeckapp/stemdeck/issues/458','https://github.com/dancasimiro/WAV.jl/issues/109'],
   fields:[f('capture','Local WAV structure readback',JSON.stringify({...wavExample,example:true}),'area')],
   quickDemos:Object.fromEntries(Object.entries({...padExamples,...streamExamples}).map(([key,result])=>[key,{capture:JSON.stringify({...result,example:true})}])),
   async readLocal(file,canceled){
    const {result}=await globalThis.KitWavRiff.read(file,canceled);
    const known={...wavHeaderCases,...Object.fromEntries(Object.entries(streamExamples).map(([key,result])=>['fictional-stream-'+key+'.wav',result])),'fictional-truncated.wav':wavExample,'fictional-complete.wav':wavControl,...Object.fromEntries(Object.entries(padExamples).map(([key,result])=>['fictional-pad-'+key+'.wav',result]))};
    return JSON.stringify({...result,example:Object.hasOwn(known,file.name)&&JSON.stringify(result)===JSON.stringify(known[file.name])});
   },
   isFictionalRun({capture}){try{return wavCapture(capture).example===true;}catch{return false;}},
   run({capture}){
    const {physical,riffEnd,data,available,flags}=wavCapture(capture);
    const size=n=>n+(n===1?' byte':' bytes');
    const pad=flags.includes('missing_chunk_pad')?Math.min(physical,riffEnd??physical):null;
    return ['Physical file length: '+physical+' bytes.',riffEnd===null?'Declared RIFF end: unknown.':'Declared RIFF end: '+riffEnd+' bytes from the beginning.',
     data===null?'Declared top-level data length: unknown.':'Declared top-level data length: '+size(data)+'; '+(riffEnd===null?'within physical EOF (RIFF end unknown)':'within both boundaries')+': '+size(available)+'.',
     ...(data!==null&&available<data?['Data shortfall within the checked boundaries: '+size(data-available)+'. This compares declarations, not missing samples.']:[]),
     ...(flags.includes('data_size_placeholder')?['A pipe may leave sizes unfinished. This alone does not prove truncation. Compare a fresh export written directly to a seekable file.']:[]),
     ...(data===0x7ffff000&&available<data?['0x7FFFF000 is also used as an unspecified length by some WAV readers. Check the export method before interpreting the shortfall as lost audio.']:[]),
     ...flags.map(k=>wavExtentLabels[k]),...(!flags.length?['No supported size or padding discrepancy found.']:[]),
     ...(pad===null?[]:['Expected pad at byte offset '+pad+' (zero-based). '+
       (pad<physical?'A byte exists there but lies outside the declared RIFF form.':'The file ends before that byte.')]),
     'Header extent only. Does not verify the sample format, audio content or playback.'].join('\n');
   },
   expected:'Physical file length: 61 bytes.\nDeclared RIFF end: 62 bytes from the beginning.\nDeclared top-level data length: 6 bytes; within both boundaries: 5 bytes.\nData shortfall within the checked boundaries: 1 byte. This compares declarations, not missing samples.\nRIFF end is past physical EOF.\nA declared chunk payload extends past physical EOF.\nHeader extent only. Does not verify the sample format, audio content or playback.'},
  {id:'ogg-opus-granule-position-readback',title:'Ogg Opus granule clock readback',zh:'Ogg Opus 粒度时钟核对',
   desc:'Translate a valid audio-page granule position into absolute PCM sample position at 48 kHz using the OpusHead pre-skip. This is a position on one logical stream’s clock, not a measured duration or a chained-file total.',
   zhDesc:'按 OpusHead pre-skip 把音频页有效 granule 转回 48 kHz PCM 绝对采样位置。只算单逻辑流时钟，不是实测时长或整条链路总长。',
   evidence:[opus+'#section-4.3',opus+'#section-4.5'],
   fields:[f('granule','Audio-page granule position (not -1)','59971'),f('skip','OpusHead pre-skip','11971')],
   run({granule,skip}){
     const g=number(granule,'Granule position',0n,9223372036854775807n),s=number(skip,'Pre-skip',0n,65535n);
     if(g<s)throw Error('The position is before the end of pre-skip; provide a usable audio-page granule.');
     const pcm=g-s;
     return 'Absolute PCM sample position: '+pcm+'.\nPosition on the 48 kHz clock: '+millis(pcm,48000n)+' s. (nearest millisecond)'+
       '\nExact position: '+(pcm/48000n)+' s + '+(pcm%48000n)+' samples at 48 kHz.'+
       '\nGranule minus pre-skip: '+g+' − '+s+' = '+pcm+' samples per channel.'+
       '\nThis clock position is not necessarily the stream duration.';
   },
   expected:'Absolute PCM sample position: 48000.\nPosition on the 48 kHz clock: 1.000 s. (nearest millisecond)\nExact position: 1 s + 0 samples at 48 kHz.\nGranule minus pre-skip: 59971 − 11971 = 48000 samples per channel.\nThis clock position is not necessarily the stream duration.'},
  {id:'ogg-opus-channel-map-index-review',title:'Ogg Opus channel map index review',zh:'Ogg Opus 声道映射索引复核',
   desc:'Review the explicit mapping-table indices in one OpusHead with a nonzero mapping family. Verifies output count and decoded index range; 255 means silence. Does not check family-specific speaker layouts or decode audio.',
   zhDesc:'检查非零映射族 OpusHead 的显式索引表，包括输出列数和解码索引范围；255 表示静音。不判断扬声器布局，不解码。',
   evidence:[opus+'#section-5.1.1'],
   fields:[f('outputs','Output channel count C','4'),f('streams','Stream count N','2'),f('coupled','Coupled stream count M','1'),f('map','Mapping bytes in decimal, comma separated','0,2,3,255')],
   run({outputs,streams,coupled,map}){
     const c=number(outputs,'Output channels',1n,255n),n=number(streams,'Streams',1n,255n),m=number(coupled,'Coupled streams',0n,255n);
     if(m>n||m+n>255n)throw Error('Coupled streams cannot exceed stream count; decoded channels cannot exceed 255.');
     const text=String(map??'');
     if(text.length>2500)throw Error('Paste no more than 2,500 characters of mapping bytes.');
     const a=text.split(',');
     if(BigInt(a.length)!==c)throw Error('Provide one mapping byte per declared output channel.');
     const out=['Decoded channels available: '+(n+m)+'.'];
     a.forEach((x,i)=>{
       const v=number(x,'Output '+(i+1)+' mapping byte',0n,255n);
       out.push('Output '+(i+1)+': '+(v===255n?'silent':v>=n+m?'index '+v+' is out of range':'uses decoded index '+v)+'.');
     });
     return out.join('\n');
   },
   expected:'Decoded channels available: 3.\nOutput 1: uses decoded index 0.\nOutput 2: uses decoded index 2.\nOutput 3: index 3 is out of range.\nOutput 4: silent.'},
  {id:'flac-streaminfo-audio-field-readback',title:'FLAC STREAMINFO audio field readback',zh:'FLAC STREAMINFO 音频参数核对',
   desc:'Open native FLAC headers locally or paste the eight STREAMINFO audio-field bytes. Compare before and after a tag save. Matching fields do not prove identical audio; this does not read audio frames or hashes.',
   zhDesc:'本地打开原生 FLAC 文件头，或粘贴八字节 STREAMINFO 音频字段。可比较编辑标签前后；不读音频帧或哈希，字段相同不代表音频相同。',
   evidence:[flac+'#section-8.2'],
   fields:[f('bytes','Eight STREAMINFO bytes in hex (before)','0b b8 02 f0 00 00 12 c0','area'),f('after','Eight STREAMINFO bytes in hex (after, optional)','0b b8 02 f0 00 00 12 c0','area')],
   readFlacStreamInfo:flacStreamInfoFile,
   holdFailedFileInputs:true,discardPriorOnFile:true,
   failedFileLabels:{bytes:'Before',after:'After'},
   clearExamplePeersWhen:()=>true,preserveEditedExamplePeers:true,preserveImportedExamplePeers:true,
   examplePeerNotice:'The other fictional FLAC field was cleared. Open or paste its real counterpart to compare.',
   normalizeExample(_key,value){return value.replace(/[ \t\r\n]/g,'').toLowerCase();},
   isFictionalRun({bytes,after}){
     const s=value=>String(value??'').replace(/[ \t\r\n]/g,'').toLowerCase();
     return !s(after)&&['0bb802f0000012c0','0ac4437000015888'].includes(s(bytes));
   },
   run({bytes,after}){
     const before=streamInfoAudioField(bytes,'Before');
     const [rate,ch,depth,count]=before;
     const first='Sample rate: '+(rate?rate+' Hz.':'0; not an audio rate.')+'\nChannels: '+ch+'.\nBits per sample: '+depth+
       (depth<4n?' (outside the supported audio range).':'.')+'\nSamples per channel: '+(count?count+'.':'unknown (zero field).');
     if(!String(after??'').trim())return first;
     const next=streamInfoAudioField(after,'After');
     const labels=['Sample rate','Channels','Bits per sample','Samples per channel'];
     const shown=(n,i)=>i===0?(n?n+' Hz':'invalid (zero)'):i===2&&n<4n?n+' (below supported range)':i===3&&!n?'unknown':String(n);
     const comparable=(n,i)=>(i!==0&&i!==3||n!==0n)&&(i!==2||n>=4n);
     const result=before.map((n,i)=>{
       const state=!comparable(n,i)||!comparable(next[i],i)?'not comparable':n===next[i]?'unchanged':'changed';
       return labels[i]+': '+shown(n,i)+' → '+shown(next[i],i)+' ('+state+').';
     });
     return 'STREAMINFO before → after:\n'+result.join('\n')+'\nChecks four declared fields only; no audio or tag identity is verified.';
   },
   expected:'STREAMINFO before → after:\nSample rate: 48000 Hz → 48000 Hz (unchanged).\nChannels: 2 → 2 (unchanged).\nBits per sample: 16 → 16 (unchanged).\nSamples per channel: 4800 → 4800 (unchanged).\nChecks four declared fields only; no audio or tag identity is verified.'},
  {id:'flac-streaminfo-md5-handoff-review',title:'FLAC stored STREAMINFO MD5 comparison',zh:'FLAC STREAMINFO 内置 MD5 交付核对',
   desc:'Compare the stored audio signature before and after tagging or delivery. Distinguishes unknown, unchanged and different declarations; does not decode audio or verify its integrity.',
   zhDesc:'比较两份 FLAC 文件头的内置音频签名，区分未知、相同和不同的声明。不解码音频，不验证完整性。',
   evidence:[flac+'#section-8.2','https://github.com/jmfontaine/copyofa/issues/63','https://github.com/chodeus/BeatsCheck/issues/333'],
   fields:[f('bytes','Stored STREAMINFO MD5 (before)',fictionalSignature,'area'),f('after','Stored STREAMINFO MD5 (after, optional)',zeroSignature,'area')],
   quickDemos:{retagMatch:{bytes:fictionalRetagSignature,after:fictionalRetagSignature},
     changedByte:{bytes:fictionalRetagSignature,after:fictionalRetagSignature.slice(0,-2)+'f7'},
     unknownDigest:{bytes:fictionalRetagSignature,after:zeroSignature}},
   readFlacStreamInfo:flacStoredSignature,
   holdFailedFileInputs:true,discardPriorOnFile:true,failedFileLabels:{bytes:'Before',after:'After'},
   clearExamplePeersWhen:()=>true,preserveEditedExamplePeers:true,preserveImportedExamplePeers:true,
   examplePeerNotice:'The other fictional signature was cleared. Open or paste its real counterpart to compare.',
   normalizeExample(_key,value){return flatHex(value);},
   isFictionalRun({bytes,after}){return [bytes,after].some(value=>[fictionalSignature,fictionalRetagSignature].includes(flatHex(value)));},
   run({bytes,after}){
     const a=signature(bytes,'Before'),b=String(after??'').trim()?signature(after,'After'):null;
     const state=s=>s===zeroSignature?'unknown (all zeros).':'present (nonzero).';
     const lines=['Before stored signature: '+state(a)];
     if(b!==null){
       lines.push('After stored signature: '+state(b));
       if(a===zeroSignature||b===zeroSignature)lines.push('Not comparable: at least one stored signature is unknown.');
       else lines.push(a===b?'Stored signatures match. This does not verify the decoded samples.':'Stored signatures differ. The header alone does not establish why.');
       if(a!==zeroSignature&&b!==zeroSignature&&a!==b){
         const changed=[];
         for(let i=0;i<16;i++)if(a.slice(2*i,2*i+2)!==b.slice(2*i,2*i+2))changed.push(i);
         lines.push('Different digest bytes: '+changed.length+' of 16. First difference: byte '+(changed[0]+1)+
           ' (native FLAC offset '+(26+changed[0])+', zero-based).',
           'Recheck that header byte against the source. The count does not measure audio differences.');
       }
     }
     lines.push('Header only. No stored value is reproduced in this report; no audio frames, CRCs or whole-file checksums were checked.');
     return lines.join('\n');
   },
   expected:'Before stored signature: present (nonzero).\nAfter stored signature: unknown (all zeros).\nNot comparable: at least one stored signature is unknown.\nHeader only. No stored value is reproduced in this report; no audio frames, CRCs or whole-file checksums were checked.'},
  {id:'flac-seektable-metadata-readback',title:'FLAC native seek table check',zh:'FLAC 本地跳转表核对',
   desc:'Open one native FLAC and find an absent, empty or inconsistent SEEKTABLE. Check duplicate, descending or out-of-bounds sample positions without uploading or decoding the audio.',
   zhDesc:'本地打开原生 FLAC，区分缺失、空表与异常跳转表，核对样本序号重复、倒序及越界，不上传、不解码。',
   evidence:[flac+'#section-8.5','https://github.com/yuroyami/KiteAudio/issues/114','https://github.com/xiph/flac/issues/935'],
   fields:[f('capture','Local FLAC seek metadata',JSON.stringify(seekTableExample),'area')],
   async readLocal(file,canceled){return JSON.stringify(await localSeekTable(file,canceled));},
   isFictionalRun({capture}){return seekExampleSignatures.includes(capture);},
   run({capture}){return seekReport(capture);},
   expected:'STREAMINFO total samples: 9000.\nSEEKTABLE rows: 4; real points: 3; placeholders: 1.\nFindings: 1.\nPoint 3: duplicates point 2.\nMetadata only. Does not verify frame offsets, decoding or playback.'},
  {id:'flac-vorbis-comment-block-review',title:'FLAC duplicate Vorbis comment block check',zh:'FLAC 重复 Vorbis 注释块核对',
   desc:'Find multiple native FLAC VORBIS_COMMENT blocks without reading tags or decoding audio. Distinguish duplicate blocks from multiple tag values inside one block.',
   zhDesc:'核对原生 FLAC 是否声明多个 VORBIS_COMMENT 注释块，不读取标签值或解码音频；区别于同一块内的多个标签值。',
   evidence:[flac+'#section-8.6','https://github.com/quodlibet/mutagen/issues/692','https://github.com/ffrt-labs/gerson/pull/52'],
   fields:[f('capture','Local FLAC metadata block headers',commentExamples[0],'area')],
   quickDemos:{flacDouble:{capture:commentExamples[0]},flacSingle:{capture:commentExamples[1]},beforeTags:{capture:commentExamples[2]},afterTags:{capture:commentExamples[3]},noPad:{capture:commentExamples[4]},zeroPad:{capture:commentExamples[5]}},
   readLocal:localFlacCommentLayout,isFictionalRun({capture}){return commentExamples.includes(capture);},
   run({capture}){return flacCommentReport(capture);},
   expected:flacCommentReport(commentExamples[0])},
  {id:'flac-seekpoint-order-review',title:'FLAC seek point order review',zh:'FLAC 跳转点排序核对',
   desc:'Check the sample-number column of one FLAC SEEKTABLE for duplicates, out-of-order points, and real points after placeholders. Supply one decimal sample number or the literal placeholder per line. This does not check byte offsets.',
   zhDesc:'复核 FLAC SEEKTABLE 样本序号列的重复、倒序和占位符后实际点。每行填十进制序号或 placeholder；不核查字节偏移。',
   evidence:[flac+'#section-8.5.1'],
   fields:[f('points','One sample number or placeholder per line','0\n88200\n44100\n88200\nplaceholder\n120000','area'),f('total','STREAMINFO total samples (optional; 0 means unknown)','')],
   quickDemos:{
     lastIndex:{points:'0\n8999\nplaceholder',total:'9000'},
     firstOutside:{points:'0\n9000\nplaceholder',total:'9000'},
     unknownCount:{points:'0\n9000\nplaceholder',total:'0'}
   },
   isFictionalRun({points,total}){return Object.values(this.quickDemos).some(x=>x.points===points&&x.total===total);},
   run({points,total}){
     const limit=String(total??'').trim()?number(total,'Total samples',0n,68719476735n):null;
     const a=rows(points),seen=new Map(),out=[];
     let last=null,placeholder=0;
     for(const [value,i] of a){
       const n=/^(?:placeholder|0xffffffffffffffff)$/i.test(value)?uint64:number(value,'Line '+i,0n,uint64);
       if(n===uint64){if(!placeholder)placeholder=i;continue;}
       if(limit&&n>=limit)out.push('Line '+i+': outside the stream; last valid sample is '+(limit-1n)+'.');
       if(placeholder)out.push('Line '+i+': real point follows placeholder on line '+placeholder+'.');
       if(seen.has(n))out.push('Line '+i+': repeats sample number on line '+seen.get(n)+'.');
       else seen.set(n,i);
       if(last!==null&&n<last)out.push('Line '+i+': sample number decreases.');
       last=n;
     }
     if(limit!==null)return (limit?'Valid sample range: 0 to '+(limit-1n)+'.':'Unknown total; bounds not checked.')+'\n'+(out.join('\n')||'No flags in the checks performed.');
     return out.join('\n')||'No ordering or duplicate flags in the supplied sample-number column.';
   },
   expected:'Line 3: sample number decreases.\nLine 4: repeats sample number on line 2.\nLine 6: real point follows placeholder on line 5.'},
  {id:'flac-cdda-cuesheet-sector-alignment',title:'FLAC CD-DA cue offset alignment',zh:'FLAC CD-DA Cue 偏移对齐',
   desc:'Check a CD-DA FLAC CUESHEET’s track or index offsets for whole 588-sample CD frames. Paste the existing offsets in samples, one per line. Track offsets and track-relative index offsets are not converted into one timeline.',
   zhDesc:'检查 CD-DA FLAC CUESHEET 的轨道或索引偏移能否被 588 样本整除。每行填原偏移；不把轨道和相对索引换算到同一时间线。',
   evidence:[flac+'#section-8.7.1',flac+'#section-8.7.1.1'],
   fields:[f('offsets','Sample offsets (one per line)','0\n1176\n2000','area')],
   quickDemos:{separateOffsets:{offsets:'1765\n587'},alignedOffsets:{offsets:'1764\n588'}},
   isFictionalRun({offsets}){return /^(?:1765\s+587|1764\s+588)$/.test(String(offsets).trim());},
   run({offsets}){
     const a=rows(offsets),out=[];
     for(const [raw,i] of a){
       const n=number(raw,'Line '+i,0n,uint64),rem=n%588n;
       if(rem){
         const lower=n-rem,upper=lower+588n;
         out.push('Line '+i+': '+rem+' sample(s) past CD frame '+n/588n+
           ' at '+lower+'; '+(588n-rem)+' short of '+upper+(upper>uint64?' (outside uint64)':'')+'.');
       }
     }
     return out.join('\n')||'All '+a.length+' supplied offsets align to 588-sample CD frames.';
   },
   expected:'Line 3: 236 sample(s) past CD frame 3 at 1764; 352 short of 2352.'}
];
})();
