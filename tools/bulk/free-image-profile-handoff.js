(() => {
'use strict';
const png='https://www.w3.org/TR/png-3/#';
const icc='https://www.color.org/specification/ICC.1-2022-05.pdf';
const f=(key,label,value,type='text')=>[key,label,value,type];
function uint(value,label,lo=0,hi=4294967295){
  const s=String(value??'').trim(),n=Number(s);
  if(!/^\d{1,12}$/.test(s)||n<lo||n>hi)throw Error(label+' expects an integer between '+lo+' and '+hi+'.');
  return n;
}
function hex(raw,length,label){
  const s=String(raw??'');
  if(s.length>1000)throw Error(label+' is too long.');
  const flat=s.trim().replace(/[ \r\n\t]/g,'');
  if(flat.length!==length*2||!/^[\da-f]+$/i.test(flat))throw Error(label+' needs '+length+' hex bytes.');
  return flat.match(/../g).map(x=>parseInt(x,16));
}
const u32=a=>a.reduce((s,b)=>s*256+b,0);
const fmt=n=>n.toFixed(5);
const jpegCoverageExample='1,3,65519\n3,3,1032',jpegHeicExample='1,1,456';
const iccMarkerId=[73,67,67,95,80,82,79,70,73,76,69,0]; // ICC_PROFILE\0
async function readJpegMarkers(file,canceled=()=>false){
 const end=file?.size;
 if(!Number.isSafeInteger(end)||end<2)throw Error('Choose a JPEG image file.');
 async function read(p,n){
  if(canceled())throw Error('Read canceled.');
  if(n>end-p)throw Error('Truncated JPEG marker header before the first scan.');
  const bytes=new Uint8Array(await file.slice(p,p+n).arrayBuffer());
  if(canceled())throw Error('Read canceled.');
  if(bytes.length!==n)throw Error('Incomplete JPEG file read.');
  return bytes;
 }
 const soi=await read(0,2);
 if(soi[0]!==255||soi[1]!==216)throw Error('This file does not start with the JPEG SOI marker.');
 let p=2,steps=0;
 const rows=[];
 while(p<end){
  if(++steps>4096)throw Error('Too many JPEG header markers or fill bytes; use a separate inspector.');
  const pair=await read(p,2);
  if(pair[0]!==255)throw Error('Expected a JPEG marker before the first scan.');
  const code=pair[1];
  if(code===255){p++;continue;}
  if(code===217)break;
  if(code===0||code===216||(code>=208&&code<=215))throw Error('Unexpected JPEG marker before the first scan.');
  if(code===1){p+=2;continue;} // TEM is standalone.
  const len=await read(p+2,2),length=256*len[0]+len[1];
  const body=p+4,bodySize=length-2;
  if(bodySize<0||bodySize>end-body)throw Error('JPEG marker length is outside the file.');
  if(code===218){
   if(length<8)throw Error('Invalid JPEG start-of-scan header length.');
   return 'pre-sos\n'+rows.join('\n');
  }
  if(code===226&&bodySize>=12){
   const prefix=await read(body,Math.min(14,bodySize));
   if(iccMarkerId.every((b,i)=>prefix[i]===b)){
    if(bodySize<14)throw Error('ICC APP2 marker is missing its sequence or total byte.');
    if(rows.length>=300)throw Error('More than 300 ICC APP2 markers; use a separate inspector.');
    rows.push([prefix[12],prefix[13],bodySize-14].join(','));
   }
  }
  p=body+bodySize;
 }
 throw Error('No JPEG start-of-scan marker found. No coverage result was produced.');
}
const heicEvidence='https://github.com/strukturag/libheif/blob/12a259a5882dd99d45ec5fc77e296a3b620d1e2e/examples/example.heic';
const heicExample='{"primary":1,"visible":2,"excluded":2}';
const heicFixture='{"primary":20004,"visible":2,"excluded":2}';
const HEIC_TYPES=new Set(['hvc1','grid','iden','iovl']),HEIC_META=new Set(['Exif','mime','uri ']);
function four(v,p){return String.fromCharCode(v.getUint8(p),v.getUint8(p+1),v.getUint8(p+2),v.getUint8(p+3));}
function bmff(v,p,end){
 if(end-p<8)throw Error('Truncated box header.');
 const n=v.getUint32(p),type=four(v,p+4),head=n===1?16:8;
 if(type==='uuid'||end-p<head)throw Error('Unsupported or truncated box header.');
 const count=n===0?BigInt(end-p):n===1?v.getBigUint64(p+8):BigInt(n);
 if(count<BigInt(head)||count>BigInt(end-p))throw Error('Box length is outside its container.');
 return {type,start:p+head,end:p+Number(count)};
}
function boxes(v,start,end,limit){
 const found=[];
 while(start<end){
  if(found.length>=limit)throw Error('Too many structural boxes in this inventory.');
  const b=bmff(v,start,end);found.push(b);start=b.end;
 }
 return found;
}
function required(v,b,n){if(!b||b.end-b.start<n)throw Error('Missing or truncated HEIC metadata.');return b.start;}
function inventory(v){
 if(v.byteLength<4||v.getUint32(0)!==0)throw Error('Use a version 0 HEIC meta box.');
 const children=boxes(v,4,v.byteLength,128);
 const get=(type,optional=false)=>{
  const b=children.filter(x=>x.type===type);
  if(b.length>1||!optional&&!b.length)throw Error('Expected one '+type+' metadata box.');
  return b[0];
 };
 const h=get('hdlr'),h0=required(v,h,12);
 if(v.getUint32(h0)!==0||four(v,h0+8)!=='pict')throw Error('The metadata handler is not a still-image picture handler.');
 const p=get('pitm'),p0=required(v,p,6),pv=v.getUint32(p0);
 if(!(pv===0&&p.end-p0===6||pv===0x1000000&&p.end-p0===8))throw Error('Unsupported primary-item declaration.');
 const primary=pv?v.getUint32(p0+4):v.getUint16(p0+4);
 const i=get('iinf'),i0=required(v,i,6),iv=v.getUint32(i0);
 if(iv!==0&&iv!==0x1000000)throw Error('Unsupported item inventory version.');
 if(iv)required(v,i,8);
 const declared=iv?v.getUint32(i0+4):v.getUint16(i0+4);
 const entries=boxes(v,i0+(iv?8:6),i.end,2000),items=new Map(),excluded=new Set();
 if(entries.length!==declared)throw Error('Declared item count does not match the metadata.');
 for(const e of entries){
  const start=required(v,e,13),version=v.getUint8(start),flags=v.getUint32(start)&0xffffff;
  if(e.type!=='infe'||(version!==2&&version!==3)||(flags&~1))throw Error('Unsupported item entry version or flags.');
  if(version===3)required(v,e,15);
  const id=version===2?v.getUint16(start+4):v.getUint32(start+4);
  const edge=start+(version===2?6:8),type=four(v,edge+2);
  if(!id||items.has(id)||v.getUint16(edge)!==0)throw Error('Invalid, duplicate or protected item identifier.');
  if(!HEIC_TYPES.has(type)&&!HEIC_META.has(type))throw Error('An unrecognized item type prevents an unambiguous count.');
  items.set(id,type);if(flags&1)excluded.add(id);
 }
 const r=get('iref',true);
 if(r){
  const r0=required(v,r,4),rv=v.getUint32(r0);
  if(rv!==0&&rv!==0x1000000)throw Error('Unsupported item-reference version.');
  const w=rv?4:2,idAt=q=>rv?v.getUint32(q):v.getUint16(q);
  for(const ref of boxes(v,r0+4,r.end,4000)){
   const q=required(v,ref,w+2),source=idAt(q),n=v.getUint16(q+w);
   if(!items.has(source)||ref.end-q!==w+2+n*w)throw Error('Invalid item reference.');
   for(let j=0;j<n;j++){
    const dest=idAt(q+w+2+j*w);
    if(!items.has(dest)||dest===source)throw Error('Invalid reference destination.');
    if(ref.type==='dimg')excluded.add(dest);
   }
   if(n&&['thmb','auxl'].includes(ref.type))excluded.add(source);
  }
 }
 if(!HEIC_TYPES.has(items.get(primary))||excluded.has(primary))throw Error('The declared primary item is absent, unsupported or not standalone.');
 let visible=0,skipped=0;
 for(const [id,type] of items)if(HEIC_TYPES.has(type)){if(excluded.has(id))skipped++;else visible++;}
 return JSON.stringify({primary,visible,excluded:skipped});
}
async function readHeic(file,canceled=()=>false){
 if(!Number.isSafeInteger(file?.size)||file.size<24)throw Error('Choose a still-image HEIC file.');
 async function read(p,n){
  if(canceled())throw Error('Read canceled.');
  const values=await file.slice(p,p+n).arrayBuffer();
  if(values.byteLength!==n)throw Error('Incomplete file read.');
  return new DataView(values);
 }
 async function header(p,end){
  const remaining=end-p;
  if(remaining<8)throw Error('Truncated box header.');
  let v=await read(p,8);
  if(v.getUint32(0)===1){
   if(remaining<16)throw Error('Truncated extended box header.');
   v=await read(p,16);
  }
  return bmff(v,0,remaining);
 }
 async function structure(start,end){
  if(end-start<4)throw Error('Truncated meta header.');
  const parts=[await read(start,4)],relevant=new Set(['hdlr','pitm','iinf','iref']);
  let p=start+4,length=4,n=0;
  while(p<end){
   if(++n>128)throw Error('Too many metadata boxes.');
   const a=await header(p,end);
   if(relevant.has(a.type)){
    length+=a.end;
    if(length>2*1024*1024)throw Error('Selected metadata exceeds 2 MiB.');
    parts.push(await read(p,a.end));
   }
   p+=a.end;
  }
  const joined=new Uint8Array(length);let at=0;
  for(const part of parts){joined.set(new Uint8Array(part.buffer),at);at+=part.byteLength;}
  return new DataView(joined.buffer);
 }
 let p=0,steps=0,brand=false,meta=null;
 while(p<file.size){
  if(++steps>256)throw Error('Too many top-level boxes.');
  const a=await header(p,file.size);
  if(steps===1&&a.type!=='ftyp')throw Error('The first box must be an HEIC file type box.');
  if(a.type==='ftyp'){
   if(steps!==1||a.end-a.start<8||a.end-a.start>4096||(a.end-a.start)%4)throw Error('Invalid file type box.');
   const data=await read(p+a.start,a.end-a.start);
   const brands=[];for(let i=0;i<data.byteLength;i+=4)if(i!==4)brands.push(four(data,i));
   brand=brands.some(x=>x==='heic'||x==='heix');
   if(!brand||['hevc','hevx','msf1','avis'].includes(brands[0]))throw Error('Only HEIC still-image collections are supported, not timed image sequences.');
  }
  if(a.type==='moov')throw Error('Timed tracks are outside the scope of this HEIC item count.');
  if(a.type==='meta'){
   if(meta)throw Error('Expected one metadata box.');
   meta=[p+a.start,p+a.end];
  }
  p+=a.end;
 }
 if(!brand||!meta)throw Error('No supported HEIC still-image metadata found.');
 return inventory(await structure(...meta));
}
globalThis.KitPack=[
  {id:'heic-still-item-export-count-review',title:'HEIC still-image item export count review',zh:'HEIC 多图导出数量核对',
   desc:'Inventory the still-picture items in one local HEIC and compare with the number of images exported from that file. Excludes hidden items, thumbnails, auxiliary pictures and derived-image inputs without reading image payloads.',
   zhDesc:'本地清点单份 HEIC 的静态图片项，对比该文件导出的图片数。排除隐藏图、缩略图、辅助图与派生图组件，不读取像素数据。',
   evidence:[heicEvidence,'https://github.com/dv-susan/heic-to-jpg-browser/discussions/1#discussioncomment-20170822'],
   fields:[f('capture','Local metadata inventory',heicExample,'area'),f('exported','Observed exported image files (optional)','1')],
   readLocal:readHeic,
   isFictionalRun:({capture})=>[heicExample,heicFixture].includes(String(capture??'').trim()),
   run({capture,exported}){
    if(String(capture??'').length>256)throw Error('Open a supported local HEIC or load the example.');
    let data;try{data=JSON.parse(capture);}catch{throw Error('Open a supported local HEIC or load the example.');}
    const {primary,visible,excluded}=data??{};
    if(!Number.isInteger(primary)||primary<1||primary>4294967295||!Number.isInteger(visible)||visible<1||!Number.isInteger(excluded)||excluded<0||visible+excluded>2000)
     throw Error('Use a valid locally extracted HEIC inventory.');
    const n=String(exported??'').trim(),seen=n?uint(n,'Exported count',0,20000):null;
    return 'Standalone still-image candidates: '+visible+' (primary ID '+primary+').\nExcluded image items: '+excluded+'.\n'+
     (seen===null?'No output count supplied.':seen===visible?'Exported file count matches; identity is not verified.':seen<visible?'Fewer output files than standalone candidates: '+seen+' versus '+visible+'.':'More output files than standalone candidates: '+seen+' versus '+visible+'.')+
     '\nNo pixel data, decoding, color or one-to-one identity was checked.';
   },expected:'Standalone still-image candidates: 2 (primary ID 1).\nExcluded image items: 2.\nFewer output files than standalone candidates: 1 versus 2.\nNo pixel data, decoding, color or one-to-one identity was checked.'},
  {id:'icc-profile-header-length-readback',title:'ICC profile header length readback',zh:'ICC 色彩配置头长度核对',
   desc:'Compare a measured standalone or extracted ICC profile length with the big-endian size declared at byte zero. Also checks the four signature bytes at offset 36. Does not check tag data or whether a profile suits the artwork.',
   zhDesc:'将独立或已提取 ICC 色彩配置的实测长度与头部偏移 0 的大端长度比对，并核查偏移 36 的签名。不验标签数据或配置是否适合图稿。',
   evidence:[icc,'https://github.com/mm2/Little-CMS/blob/master/include/lcms2.h'],
   fields:[f('length','Measured extracted profile length, bytes','3148'),f('size','Offset 0: four profile length bytes in hex','00 00 0c 50'),
     f('signature','Offset 36: four signature bytes in hex','61 63 73 70')],
   run({length,size,signature}){
     const measured=uint(length,'Measured length'),n=u32(hex(size,4,'Size field')),sig=hex(signature,4,'Signature');
     if(String.fromCharCode(...sig)!=='acsp')throw Error('Profile header signature is not acsp.');
     if(n<132)throw Error('Declared size cannot hold the 128-byte header and four-byte tag count.');
     return 'ICC header signature: acsp.\nDeclared profile bytes: '+n+'. Measured: '+measured+'.\n'+
       (n===measured?'Profile lengths agree.':'Measured minus declared: '+(measured-n)+' bytes.');
   },expected:'ICC header signature: acsp.\nDeclared profile bytes: 3152. Measured: 3148.\nMeasured minus declared: -4 bytes.'},
  {id:'icc-tag-table-span-review',title:'ICC tag table byte span review',zh:'ICC 标签表字节区间核对',
   desc:'Check a full tag list from an ICC inspector using signature, offset and byte length. Reports alignment, header/table overlap, bounds and partial overlap; identical payload spans can be shared. No tag decoding or type compatibility check.',
   zhDesc:'用检查器的完整 ICC 标签表（签名、偏移和长度）核对对齐、与头表重叠、越界和部分重叠；同区间数据可以共用。不解码标签或核对类型兼容。',
   evidence:[icc,'https://github.com/mm2/Little-CMS/blob/master/src/cmsio0.c'],
   fields:[f('length','Declared profile bytes','240'),f('tags','Complete table: 4-character signature,offset,length','desc,168,36\ncprt,204,30\nwtpt,228,20','area')],
   run({length,tags}){
     const profile=uint(length,'Profile length',132),s=String(tags??'').trim();
     if(!s||s.length>20000)throw Error('Paste a nonempty complete tag table.');
     const lines=s.split(/\r?\n/);
     if(lines.length>250)throw Error('Review at most 250 tags.');
     const end=132+12*lines.length,seen=new Set(),issues=[],spans=[];
     for(const [i,line] of lines.entries()){
       const row=line.split(',');
       if(row.length!==3||!(/^[\x20-\x7e]{4}$/.test(row[0])))throw Error('Row '+(i+1)+' needs a four-character signature, offset and length.');
       const key=row[0],start=uint(row[1],'Offset'),count=uint(row[2],'Size',1),stop=start+count;
       if(seen.has(key))issues.push('Duplicate tag signature '+JSON.stringify(key)+'.');
       seen.add(key);
       if(start%4)issues.push(key+': offset is not four-byte aligned.');
       if(start<end)issues.push(key+': overlaps the header or tag table.');
       if(stop>profile)issues.push(key+': extends past declared profile length.');
       for(const pair of spans){
         if(start<pair.stop&&stop>pair.start&&(start!==pair.start||stop!==pair.stop))
           issues.push(key+': partially overlaps '+pair.key+'.');
       }
       spans.push({key,start,stop});
     }
     return 'Tag rows: '+lines.length+'. Payload must start at or after byte '+end+'.\n'+
       (issues.join('\n')||'No checked span issue; shared identical spans are permitted.');
   },expected:'Tag rows: 3. Payload must start at or after byte 168.\nwtpt: extends past declared profile length.\nwtpt: partially overlaps cprt.'},
  {id:'jpeg-icc-app2-segment-coverage',title:'JPEG ICC APP2 segment coverage review',zh:'JPEG ICC APP2 分段覆盖核对',
   desc:'Open a local JPEG to check ICC APP2 numbering and payload lengths before the first scan, or paste a marker inventory. Find missing and repeated numbers without uploading the JPEG, reading the profile payload or decoding pixels.',
   zhDesc:'本地打开 JPEG，核对首次扫描前的 ICC APP2 段号、声明总段数和载荷长度，也可粘贴已有清单。检查缺段和重复编号，不上传、不读取配置载荷或解码像素。',
   evidence:[icc,'https://github.com/libjpeg-turbo/libjpeg-turbo/blob/main/src/jdicc.c','https://github.com/libjpeg-turbo/libjpeg-turbo/blob/main/src/jcicc.c'],
   fields:[f('markers','Each marker: sequence,total,profile bytes (excluding 14-byte APP2 ICC header)',jpegCoverageExample,'area'),f('capture','Local JPEG header inventory','')],
   heicMarkers:{markers:jpegHeicExample},
   readLocal:readJpegMarkers,
   resetDependentFields:{markers:['capture']},
   resetDependentMessage:'Using the pasted marker inventory instead of the file readback.',
   isFictionalRun:({markers,capture})=>[jpegCoverageExample,jpegHeicExample,'1,7,65519\n2,7,65519\n3,7,65519\n4,7,65519\n5,7,65519\n6,7,65519\n7,7,6674'].includes(String(capture||markers||'').replace(/^pre-sos\n/,'').replace(/\r\n?/g,'\n').trim()),
   run({markers,capture}){
     const local=String(capture??'').startsWith('pre-sos\n');
     const scope=local?'Scope: before the first JPEG scan only. Later markers and ICC profile contents were not checked.\n':'';
     const s=String(local?capture.slice(8):markers??'').trim();
     if(local&&!s)return scope+'No ICC APP2 markers found in the checked header.';
     if(!s||s.length>15000)throw Error('Paste a small ICC marker listing.');
     const rows=s.split(/\r?\n/);
     if(rows.length>300)throw Error('Review at most 300 marker entries.');
     let total=null,sum=0;
     const seen=new Set(),issues=[];
     rows.forEach((row,i)=>{
       const a=row.split(',');
       if(a.length!==3)throw Error('Row '+(i+1)+' expects sequence,total,profile bytes.');
       const n=uint(a[0],'Sequence',0,255),t=uint(a[1],'Marker total',0,255),b=uint(a[2],'Payload length',0,65533);
       if(n===0)issues.push('Row '+(i+1)+': sequence zero is invalid (numbering starts at 1).');
       if(t===0)issues.push('Row '+(i+1)+': declared marker total zero is invalid.');
       if(total===null&&t>0)total=t;
       if(total!==null&&t!==total)issues.push('Row '+(i+1)+': declared marker total differs from first nonzero total.');
       if(n>t||(total!==null&&n>total))issues.push('Row '+(i+1)+': sequence exceeds a declared total.');
       if(seen.has(n))issues.push('Row '+(i+1)+': repeats sequence '+n+'.');
       if(b>65519)issues.push('Row '+(i+1)+': profile payload exceeds 65519 bytes.');
       seen.add(n);sum+=b;
     });
     const missing=Array.from({length:total},(_,i)=>i+1).filter(n=>!seen.has(n));
     if(missing.length)issues.push('Missing sequence number(s): '+missing.join(', ')+'.');
     return scope+'Listed payload bytes (before any deduplication): '+sum+'.\n'+
       (issues.join('\n')||'Sequence coverage and reported marker lengths agree.');
   },expected:'Listed payload bytes (before any deduplication): 66551.\nMissing sequence number(s): 2.'},
  {id:'png-color-chunk-precedence-preview',title:'PNG color chunk precedence preview',zh:'PNG 色彩块优先级预览',
   desc:'Compare inventoried PNG color chunks with the subset a known decoder understands. Returns the highest-priority supported metadata in PNG Third Edition. Does not check the data inside the chunks, pixel colors, profile validity or actual application behavior.',
   zhDesc:'将已清点的 PNG 色彩块与已知解码器支持范围比较，按 PNG 第三版列出优先元数据。不验块内容、像素色值、配置有效性或实际应用行为。',
   evidence:[png+'color-chunk-precendence'],
   fields:[f('present','Color chunks present','cICP,iCCP,sRGB,gAMA,cHRM'),f('supports','Color chunks understood by the decoder','iCCP,sRGB,gAMA,cHRM')],
   run({present,supports}){
     const tiers=[['cICP'],['iCCP'],['sRGB'],['cHRM','gAMA']],allowed=tiers.flat();
     function set(raw){
       const s=String(raw??'').trim();
       if(!s||s.length>100)throw Error('List one or more known color chunk types.');
       const list=s.split(/[,\s]+/);
       if(list.some(x=>!allowed.includes(x))||new Set(list).size!==list.length)throw Error('Use each supplied color chunk type once.');
       return new Set(list);
     }
     const has=set(present),can=set(supports),matches=tiers.map(t=>t.filter(x=>has.has(x)&&can.has(x)));
     const top=matches.findIndex(t=>t.length),others=top<0?[]:matches.slice(top+1).flat();
     const base=top<0?'No listed color chunk is both present and understood.':'Preferred understood chunk(s): '+matches[top].join(', ')+'.';
     return base+(others.length?'\nLower-priority understood chunk(s): '+others.join(', ')+'.':'')+
       (has.has('iCCP')&&has.has('sRGB')?'\nEncoding review: PNG recommends not writing both iCCP and sRGB.':'');
   },expected:'Preferred understood chunk(s): iCCP.\nLower-priority understood chunk(s): sRGB, cHRM, gAMA.\nEncoding review: PNG recommends not writing both iCCP and sRGB.'},
  {id:'png-gama-fixed-point-readback',title:'PNG gAMA fixed-point gamma readback',zh:'PNG gAMA 固定精度伽马读回',
   desc:'Read four big-endian gAMA data bytes as image gamma and compare with an expected gAMA integer. The result is file metadata, not monitor gamma or proof that gAMA wins precedence.',
   zhDesc:'解读 gAMA 数据的四个大端字节得到图像伽马，与预期 gAMA 整数比对。只读文件元数据，不是显示器伽马，也不意味着 gAMA 优先生效。',
   evidence:[png+'11gAMA'],
   fields:[f('data','Four gAMA data bytes in hex','00 00 b1 8f'),f('wanted','Expected encoded gAMA integer','45455')],
   quickDemos:{gammaMatch:{data:'00 00 b1 8f',wanted:'45455'},gammaSwap:{data:'00 00 8f b1',wanted:'45455'}},
   isFictionalRun:({data,wanted})=>Number(wanted)===45455&&['0000b18f','00008fb1'].includes(String(data).replace(/\s/g,'').toLowerCase()),
   run({data,wanted}){
     const bytes=hex(data,4,'gAMA data'),value=u32(bytes),expected=uint(wanted,'Expected gamma',1,2147483647);
     if(!value||value>2147483647)throw Error('gAMA must be a positive PNG four-byte integer (at most 2147483647).');
     const target=[24,16,8,0].map(shift=>(expected>>>shift)&255);
     const diff=target.flatMap((v,i)=>v===bytes[i]?[]:[i+1]);
     return 'Encoded gAMA integer: '+value+'.\nImage gamma: '+fmt(value/100000)+'.\n'+
       (value===expected?'Matches the expected encoded value.':'Encoded value differs by '+(value-expected)+'.')+
       '\nExpected gAMA bytes: '+target.map(v=>v.toString(16).padStart(2,'0')).join(' ')+'.'+
       (diff.length?'\nDiffering positions (1-based): '+diff.join(', ')+'.':'');
   },expected:'Encoded gAMA integer: 45455.\nImage gamma: 0.45455.\nMatches the expected encoded value.\nExpected gAMA bytes: 00 00 b1 8f.'},
  {id:'png-chrm-chromaticity-readback',title:'PNG cHRM chromaticity pair readback',zh:'PNG cHRM 白点与色度坐标读回',
   desc:'Read the eight cHRM integers already extracted from a PNG inspector, in white/red/green/blue order. Shows exact decimal x,y values and flags unusual points with a negative implied z. Does not calculate a color matrix or judge competing color chunks.',
   zhDesc:'按白、红、绿、蓝的顺序读已从检查器提取的八个 cHRM 整数，输出十进制 x,y；隐含 z 为负时标注复核。不算色彩矩阵或判定哪个色彩块生效。',
   evidence:[png+'11cHRM'],
   fields:[f('points','White x,y; red x,y; green x,y; blue x,y (four lines)','31270,32900\n64000,33000\n30000,60000\n15000,6000','area')],
   run({points}){
     const s=String(points??'');
     if(s.length>1000)throw Error('Use four short numeric pairs.');
     const rows=s.trim().split(/\r?\n/);
     if(rows.length!==4)throw Error('Supply four x,y pairs in white, red, green, blue order.');
     return rows.map((row,i)=>{
       const a=row.split(',');
       if(a.length!==2)throw Error('Line '+(i+1)+' requires x,y.');
       const [x,y]=a.map(v=>uint(v,'Coordinate',0,2147483647));
       return ['White','Red','Green','Blue'][i]+': '+fmt(x/100000)+', '+fmt(y/100000)+
         (x+y>100000?' (negative implied z; review intended point).':'.');
     }).join('\n');
   },expected:'White: 0.31270, 0.32900.\nRed: 0.64000, 0.33000.\nGreen: 0.30000, 0.60000.\nBlue: 0.15000, 0.06000.'}
];
})();
