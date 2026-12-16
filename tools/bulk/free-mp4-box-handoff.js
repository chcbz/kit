(() => {
'use strict';
const gp='https://github.com/gpac/gpac/blob/master/src/isomedia/';
const iso='https://www.w3.org/TR/mse-byte-stream-format-isobmff/';
const box=gp+'box_code_base.c';
const f=(key,label,value,type='text')=>[key,label,value,type];
const U32=4294967295n,U64=18446744073709551615n;
function unsigned(raw,label,min=0n,max=U64){
  const s=String(raw??'').trim();
  if(!/^(?:\d{1,20}|0x[0-9a-f]{1,16})$/i.test(s)||BigInt(s)<min||BigInt(s)>max)
    throw Error(label+' requires unsigned decimal or 0x hex between '+min+' and '+max+'.');
  return BigInt(s);
}
function hex(raw,label){
  const s=String(raw??'').trim().replace(/[ \t\r\n]/g,'');
  if(s.length>64||!/^(?:[A-Fa-f0-9]{2})+$/.test(s))throw Error(label+' requires up to 32 paired hex bytes.');
  return s.match(/../g);
}
function gcd(a,b){while(b)[a,b]=[b,a%b];return a;}
const be=bytes=>BigInt('0x'+bytes.join(''));
function time(ticks,scale){
  const n=ticks<0n?-ticks:ticks,q=n/scale,r=n%scale;
  const d=(r*1000000000n/scale).toString().padStart(9,'0');
  return (ticks<0n?'-':'')+q+'.'+d;
}
const handcheckExample={table:'18,1000\n6,2000',count:'30',ticks:'30000'};
const cadenceExample={table:handcheckExample.table,scale:'30000',nominal:'30'};
const equalTables={mixed:'2,500\n2,1500',uniform:'4,1000'};
const controls=fields=>Object.fromEntries(Object.entries(equalTables).map(([name,table])=>[name,{table,...fields}]));
const equalTable=table=>Object.values(equalTables).includes(String(table).trim().replace(/\r\n/g,'\n'));
function timingRows(table){
  const s=String(table??'').trim();
  if(!s||s.length>50000)throw Error('Paste a small stts listing.');
  const rows=s.split(/\r?\n/);
  if(rows.length>2000)throw Error('Use up to 2,000 stts rows.');
  return rows.map((row,i)=>{
    const pair=row.split(',');
    if(pair.length!==2)throw Error('Row '+(i+1)+' expects sample_count,sample_delta.');
    return [unsigned(pair[0],'Sample count',1n,U32),unsigned(pair[1],'Sample delta',0n,U32)];
  });
}
function reduced(n,d){const g=gcd(n,d);return d/g===1n?String(n/g):n/g+'/'+d/g;}
function nominalRate(raw){
 const s=String(raw??'').trim();
 if(!s)return null;
 const m=/^(\d{1,10})(?:\/(\d{1,10}))?$/.exec(s);
 if(!m)throw Error('Use an integer or fraction such as 30 or 30000/1001 for nominal rate.');
 return [unsigned(m[1],'Nominal numerator',1n,U32),unsigned(m[2]||'1','Nominal denominator',1n,U32)];
}
const fictionalSync={count:12,points:[],timing:null},fictionalSyncControl={count:12,points:[1,5,9],timing:12,preview:[['0','1'],['4','5'],['8','9']]},fictionalSyncAbsent={count:12,points:null,timing:null};
const fictionalSyncMismatch={...fictionalSyncControl,timing:8,preview:[['0','1'],['4','5'],null]};
const fictionalSyncKeys=[fictionalSync,fictionalSyncControl,fictionalSyncAbsent,fictionalSyncMismatch,
  {count:12,points:[1,5,9],timing:null}].map(x=>JSON.stringify(x));
function syncTableReport(capture){
 let a;
 if(String(capture??'').length<=180000)try{a=JSON.parse(capture);}catch{}
 const word=n=>Number.isInteger(n)&&n>=0&&n<=4294967295;
 if(!a||!word(a.count)||!(a.points===null||Array.isArray(a.points)&&a.points.length<=16000&&a.points.every(word)))
   throw Error('Open a non-fragmented MP4, or load the fictional example.');
 const lines=['Declared video samples: '+a.count+'.'];
 if(Number.isSafeInteger(a.timing)&&a.timing>=0)
   lines.push('stts timing rows declare '+a.timing+' samples: '+(a.timing===a.count?'agrees with the size table.':'does not match the size table. Sync ordinals are compared only against the size table below.'));
 else if(a.timing==='invalid')lines.push('Could not cross-check the timing count: malformed, unsupported, or duplicate stts.');
 else if(a.timing==='limit')lines.push('Could not cross-check the timing count: more than 16,000 stts rows.');
 else lines.push('No stts timing count available; the size-table count is not cross-checked.');
 if(a.points===null)lines.push('No stss box: container convention treats all samples as sync; media frames were not checked.');
 else if(!a.points.length)lines.push('stss is present with zero entries. This is an empty explicit list, not an absent box.');
 else{
   let previous=0;const seen=new Set(),findings=[];
   a.points.forEach((v,i)=>{
     const row=i+1;
     if(v===0||v>a.count)findings.push('Row '+row+': outside the one-based sample range.');
     if(seen.has(v))findings.push('Row '+row+': duplicate sample number.');
     if(i&&v<previous)findings.push('Row '+row+': sample number decreases.');
     seen.add(v);previous=v;
   });
   lines.push('Explicit sync rows: '+a.points.length+'. Findings: '+findings.length+'.',...findings.slice(0,80));
   if(Number.isSafeInteger(a.timing)&&a.timing>=0&&a.timing<a.count){
     const uncovered=[];
     a.points.forEach((v,i)=>{
       if(v>a.timing&&v<=a.count)uncovered.push('Row '+(i+1)+': sample '+v+' has no matching stts interval.');
     });
     lines.push('Size-valid sync rows beyond timing coverage: '+uncovered.length+'.',...uncovered.slice(0,20));
     if(uncovered.length>20)lines.push('Showing the first 20 uncovered rows.');
   }
   if(findings.length>80)lines.push('Showing the first 80 findings.');
   if(Array.isArray(a.preview)){
     const intervals=[];
     a.preview.slice(0,Math.min(a.points.length,5)).forEach((pair,i)=>{
       if(!Array.isArray(pair)||pair.length!==2||!pair.every(x=>typeof x==='string'&&/^\d{1,20}$/.test(x)))return;
       intervals.push('Row '+(i+1)+': sample '+a.points[i]+' ['+pair[0]+', '+pair[1]+')'+(pair[0]===pair[1]?' (zero delta)':''));
     });
     if(intervals.length)lines.push('Decode ticks for covered rows among the first five (end excluded, not presentation time):',...intervals);
   }
 }
 return [...lines,'Sample-table declarations only. Does not verify keyframes, seek speed, or playback.'].join('\n');
}
const uuidHeader='00 00 00 01 75 75 69 64 00 00 00 00 00 00 00 28 00 11 22 33 44 55 66 77 88 99 aa bb cc dd ee ff';
const uuidControls={uuidFits:{header:uuidHeader,remaining:'1000 - 960'},uuidShort:{header:uuidHeader,remaining:'999 - 960'}};
function boxRemainder(raw){
  const parts=String(raw).split('-');
  if(parts.length===1)return unsigned(raw,'File bytes remaining',8n);
  if(parts.length!==2)throw Error('Use remaining bytes or file size minus the zero-based box offset.');
  const size=unsigned(parts[0],'File size'),at=unsigned(parts[1],'Box offset');
  if(at>size)throw Error('The box start is beyond the file end.');
  return size-at;
}
const mdhdCases={
  narrow:{version:'0',scale:'1',duration:'4294967295',boxHex:''},
  wide:{version:'1',scale:'1',duration:'4294967295',boxHex:''},
  mediaBox:{version:'',scale:'',duration:'',boxHex:'00000020 6d646864 00000000 00000000 00000000 0000bb80 0041eb7b 00000000'}
};
const compactBox=raw=>String(raw??'').replace(/[ \t\r\n]/g,'').toLowerCase();
function mdhdFields(raw){
  const text=compactBox(raw);
  if(!/^(?:[0-9a-f]{2}){32,52}$/.test(text))throw Error('Paste one complete mdhd box in paired hex bytes, including size and type.');
  const b=text.match(/../g),size=be(b.slice(0,4)),start=size===1n?16:8;
  if(b.slice(4,8).join('')!=='6d646864')throw Error('Expected mdhd, not a movie, track or other box.');
  if(size===0n||(start===16?be(b.slice(8,16)):size)!==BigInt(b.length))
    throw Error('The explicit mdhd box size must equal the pasted byte count.');
  const v=be([b[start]]);
  if(v>1n||be(b.slice(start+1,start+4))!==0n)throw Error('Use mdhd version 0 or 1 with zero flags.');
  if(b.length!==start+(v?36:24))throw Error('The box length does not match the mdhd version.');
  const at=start+(v?20:12);
  return {version:String(v),scale:String(be(b.slice(at,at+4))),duration:String(be(b.slice(at+4,at+(v?12:8))))};
}
globalThis.KitPack=[
  {id:'mp4-sync-sample-table-readback',title:'MP4 empty or missing sync sample table check',zh:'MP4 同步采样表空表与缺表核对',
   desc:'Open a non-fragmented MP4 locally. Distinguish absent stss from an empty sync list, check explicit ordinals against the size table, and compare its count with stts timing rows. No decoding or upload.',
   zhDesc:'在本机读取非分片 MP4，区分 stss 缺失与显式空表，依据采样大小表核对序号，再与 stts 时间表的采样总数交叉检查。不上传、不解码。',
   evidence:['https://developer.apple.com/documentation/quicktime-file-format/sync_sample_atom','https://github.com/Silo-Server/silo-server/issues/5489','https://github.com/electather/nama-rust/issues/1128'],
   fields:[f('capture','Local video sample-table summary',JSON.stringify(fictionalSync),'area')],
   async readLocal(file,canceled){return JSON.stringify(await globalThis.KitMp4SyncTable(file,canceled));},
   quickDemos:Object.fromEntries(Object.entries({syncShort:fictionalSyncMismatch,syncMatch:fictionalSyncControl,
     syncAbsent:fictionalSyncAbsent,syncEmpty:fictionalSync}).map(([key,data])=>[key,{capture:JSON.stringify(data)}])),
   isFictionalRun({capture}){return fictionalSyncKeys.includes(capture);},
   run({capture}){return syncTableReport(capture);},
   expected:'Declared video samples: 12.\nNo stts timing count available; the size-table count is not cross-checked.\nstss is present with zero entries. This is an empty explicit list, not an absent box.\nSample-table declarations only. Does not verify keyframes, seek speed, or playback.'},
  {id:'mp4-box-header-size-readback',title:'MP4 box header size and payload readback',zh:'MP4 盒头长度与载荷核对',
   desc:'Read one top-level MP4 box header using its 32-bit size, optional 64-bit largesize, or size zero to EOF. Counts the optional 16-byte UUID user type. Compares the total against bytes remaining in the file; does not open or parse the box payload.',
   zhDesc:'按 32 位长度、可选 64 位 largesize 或长度零至 EOF 解读一个顶层 MP4 盒头，计入 UUID 用户类型。与文件剩余字节核对，不解析载荷。',
   evidence:[gp+'box_funcs.c','https://mp4ra.org/registered-types/boxes'],
   fields:[f('header','Exact header bytes in hex','00 00 00 01 6d 64 61 74 00 00 00 01 00 00 00 20'),
     f('remaining','Bytes remaining, or file size minus box offset (e.g. 1000 - 960)','4294967328')],
   quickDemos:uuidControls,
   isFictionalRun({header,remaining}){
     return compactBox(header)===compactBox(uuidHeader)&&['40','39','1000-960','999-960'].includes(String(remaining).replace(/\s/g,''));
   },
   run({header,remaining}){
     const b=hex(header,'Box header'),left=boxRemainder(remaining);
     if(b.length<8)throw Error('Start with the eight-byte base header.');
     const n=be(b.slice(0,4)),s=String.fromCharCode(...b.slice(4,8).map(h=>parseInt(h,16)));
     if(!/^[\x20-\x7e]{4}$/.test(s))throw Error('This preview supports printable four-character box types.');
     const h=(n===1n?16:8)+(s==='uuid'?16:0);
     if(b.length!==h)throw Error('This type and size flag require exactly '+h+' header bytes.');
     const total=n===0n?left:n===1n?be(b.slice(8,16)):n,payload=total-BigInt(h);
     if(payload<0n)throw Error('Box size is smaller than its header.');
     if(left<BigInt(h))throw Error('Only '+left+' bytes remain at this offset; the '+h+'-byte header itself does not fit.');
     return (String(remaining).includes('-')?'Bytes remaining at the box start: '+left+'.\n':'')+'Box '+s+': '+total+' bytes total. Header: '+h+' bytes.\nDeclared payload: '+payload+' bytes.\n'+
       (total>left?'Box extends '+(total-left)+(total-left===1n?' byte':' bytes')+' past the file end.':'Fits within the supplied bytes remaining.')+
       (n===0n?'\nSize zero uses the file end.':'');
   },expected:'Box mdat: 4294967328 bytes total. Header: 16 bytes.\nDeclared payload: 4294967312 bytes.\nFits within the supplied bytes remaining.'},
  {id:'mp4-mdhd-media-duration-review',title:'MP4 mdhd media duration review',zh:'MP4 mdhd 媒体时长读回',
   desc:'Convert an already extracted mdhd duration and timescale to media seconds. Respects version-specific unsigned length and all-ones unknown duration. This is track media elapsed time, not movie timeline, edits, or presentation duration.',
   zhDesc:'从已提取的 mdhd duration 和 timescale 换算媒体秒数，区分版本位宽与全 1 未知值。不代表电影时间线、编辑列表后时长或呈现时长。',
   evidence:[box,'https://mp4ra.org/registered-types/boxes'],
   fields:[f('version','mdhd version (0 or 1)','0'),f('scale','Media timescale','48000'),f('duration','Media duration in ticks','4320123'),
     f('boxHex','Optional complete mdhd box in hex (overrides all three fields above; clear to use them again)','','area')],
   quickDemos:mdhdCases,
   isFictionalRun({version,scale,duration,boxHex}){
     const raw=compactBox(boxHex);
     if(raw)return raw===compactBox(mdhdCases.mediaBox.boxHex);
     return [mdhdCases.narrow,mdhdCases.wide].some(c=>c.version===version&&c.scale===scale&&c.duration===duration);
   },
   run({version,scale,duration,boxHex}){
     const fromBox=!!compactBox(boxHex);
     if(fromBox)({version,scale,duration}=mdhdFields(boxHex));
     const v=unsigned(version,'Version',0n,1n),s=unsigned(scale,'Timescale',1n,U32),max=v?U64:U32,d=unsigned(duration,'Duration',0n,max);
     const source=fromBox?'Parsed mdhd version '+v+'; timescale '+s+'; duration '+d+' ticks. Manual inputs ignored.\n':'';
     if(d===max)return source+'Duration uses the all-ones unknown sentinel for version '+v+'.';
     return source+'Duration in media ticks: '+d+' at '+s+' ticks/s.\nMedia duration: '+time(d,s)+' s (truncated at 9 decimal places).';
   },expected:'Duration in media ticks: 4320123 at 48000 ticks/s.\nMedia duration: 90.002562500 s (truncated at 9 decimal places).'},
  {id:'mp4-tfdt-fragment-decode-anchor-review',title:'MP4 tfdt fragment decode anchor review',zh:'MP4 tfdt 片段解码起点核对',
   desc:'Decode the extracted tfdt baseMediaDecodeTime bytes using the box version, then compare to an optional expected decode tick from the same track. Not presentation time, display order, or a fragment parser.',
   zhDesc:'按盒版本解读已提取的 tfdt baseMediaDecodeTime 字节，并与可选的同轨预期解码 tick 比对。不计算呈现时间和显示顺序，也不解析片段。',
   evidence:[box,iso],
   fields:[f('version','tfdt version (0 or 1)','1'),f('bytes','Exactly baseMediaDecodeTime bytes in hex','00 00 00 01 00 00 00 10'),
     f('scale','Track media timescale','90000'),f('expected','Expected base decode tick (optional)','4294967296')],
   run({version,bytes,scale,expected}){
     const v=unsigned(version,'Version',0n,1n),b=hex(bytes,'Base decode time'),s=unsigned(scale,'Timescale',1n,U32);
     if(b.length!==(v?8:4))throw Error('Use '+(v?8:4)+' decode time bytes for this version.');
     const tick=be(b),e=String(expected??'').trim(),d=e===''?null:tick-unsigned(e,'Expected tick');
     return 'Base decode time: '+tick+' ticks.\nDecode time: '+time(tick,s)+' s (truncated at 9 decimal places).'+
       (d===null?'':'\nDecoded minus expected: '+d+' ticks.');
   },expected:'Base decode time: 4294967312 ticks.\nDecode time: 47721.859022222 s (truncated at 9 decimal places).\nDecoded minus expected: 16 ticks.'},
  {id:'mp4-trun-entry-byte-budget',title:'MP4 trun flag and entry byte budget',zh:'MP4 trun 采样记录字节预算',
   desc:'Compute the byte count after version and flags for one standard trun, from the supplied flags and sample_count. Includes run prefix and fields present per sample; does not locate media bytes or validate samples.',
   zhDesc:'按标准 trun 的 flags 和 sample_count 计算版本与标志之后的字节数，计入固定字段和逐采样字段。不定位媒体数据或验证采样内容。',
   evidence:[box,iso],
   fields:[f('flags','trun flags, 24-bit decimal or 0x hex','0x000301'),f('samples','sample_count','3'),
     f('measured','Measured bytes after version and flags','28')],
   run({flags,samples,measured}){
     const n=Number(unsigned(flags,'Flags',0n,16777215n)),count=unsigned(samples,'Sample count',0n,U32),
       have=unsigned(measured,'Measured bytes');
     if(n&~0xf05||n&4&&n&0x400)throw Error('Unknown flags or concurrent first-sample and per-sample flags.');
     const head=['sample_count'],fields=[];
     if(n&1)head.push('data_offset');
     if(n&4)head.push('first_sample_flags');
     for(const [bit,key] of [[0x100,'sample_duration'],[0x200,'sample_size'],[0x400,'sample_flags'],[0x800,'sample_composition_time_offset']])
       if(n&bit)fields.push(key);
     const prefix=4*head.length,per=4*fields.length,need=BigInt(prefix)+BigInt(per)*count;
     let detail='';
     if(have<need){
       const pos=have-BigInt(prefix),part=have%4n;
       // If there are no entry fields, a shortage can only occur in the prefix.
       const field=pos<0n?head[Number(have/4n)]:
         'sample '+(1n+pos/BigInt(per))+' '+fields[Number(pos%BigInt(per)/4n)];
       detail='\nFirst incomplete field: '+field+' ('+part+'/4 bytes present).'+
         '\nField starts at byte '+(have-part)+'; first missing byte '+have+' (zero-based after version and flags).';
     }
     return 'Run prefix after full-box flags: '+prefix+' bytes.\nPer-sample bytes: '+per+'.\nRequired bytes: '+need+'.\n'+
       (need===have?'Byte count matches.':'Measured minus required: '+(have-need)+' bytes.')+detail;
   },expected:'Run prefix after full-box flags: 8 bytes.\nPer-sample bytes: 8.\nRequired bytes: 32.\nMeasured minus required: -4 bytes.\nFirst incomplete field: sample 3 sample_size (0/4 bytes present).\nField starts at byte 28; first missing byte 28 (zero-based after version and flags).'},
  {id:'mp4-tkhd-display-dimension-readback',title:'MP4 tkhd display dimension readback',zh:'MP4 tkhd 显示尺寸定点值读回',
   desc:'Read the final two unsigned 16.16 width and height fields already extracted from a video track header. Compares optionally with coded dimensions you supply. Does not apply track matrix, clean aperture or pixel aspect ratio.',
   zhDesc:'解读视频轨 tkhd 已提取的末尾两个无符号 16.16 宽高值，可选与提供的编码尺寸核对。不应用轨道矩阵、干净孔径或像素宽高比。',
   evidence:[box,'https://mp4ra.org/registered-types/boxes'],
   fields:[f('bytes','Exactly width then height bytes in hex','07 80 80 00 04 38 00 00'),f('coded','Optional coded width,height','1920,1080')],
   run({bytes,coded}){
     const b=hex(bytes,'Display dimension fields'),raw=String(coded??'').trim();
     if(b.length!==8)throw Error('Use exactly four width bytes followed by four height bytes.');
     const w=be(b.slice(0,4)),h=be(b.slice(4)),value=n=>(Number(n)/65536).toFixed(16).replace(/0+$/,'').replace(/\.$/,'');
     let note='';
     if(raw){
       const p=raw.split(',');
       if(p.length!==2)throw Error('Coded size expects width,height.');
       const a=unsigned(p[0],'Coded width',1n,U32),b=unsigned(p[1],'Coded height',1n,U32);
       const delta=(field,size)=>{
         const diff=field-size*65536n;
         const magnitude=diff<0n?-diff:diff;
         // Format the fractional part separately: a uint32 coded size can lose low bits as a float.
         const fraction=value(magnitude%65536n).slice(1);
         return (diff<0n?'-':diff>0n?'+':'')+String(magnitude/65536n)+fraction;
       };
       note='\nDeclared dimensions '+(w===a*65536n&&h===b*65536n?'match':'differ from')+' the supplied coded size.'+
         '\nDeclared minus coded: width '+delta(w,a)+', height '+delta(h,b)+'.';
     }
     return 'Declared tkhd dimensions: '+value(w)+' × '+value(h)+'.'+note;
   },expected:'Declared tkhd dimensions: 1920.5 × 1080.\nDeclared dimensions differ from the supplied coded size.\nDeclared minus coded: width +0.5, height 0.'},
  {id:'mp4-pasp-display-aspect-preview',title:'MP4 pasp pixel and display aspect preview',zh:'MP4 pasp 像素与画面宽高比核对',
   desc:'Use the pasp hSpacing:vSpacing pair with the coded raster dimensions to compute the unrotated display ratio. Returns reduced whole-number ratios. Does not apply cropping, clean aperture, track matrices or player behavior.',
   zhDesc:'结合 pasp 的 hSpacing:vSpacing 与编码像素尺寸，输出未旋转画面及像素的约分宽高比。不考虑裁切、干净孔径、轨道矩阵或播放软件行为。',
   evidence:[box,'https://mp4ra.org/registered-types/boxes'],
   fields:[f('width','Coded width','720'),f('height','Coded height','480'),f('hspace','pasp hSpacing','32'),f('vspace','pasp vSpacing','27')],
   aspectExamples:[
     {id:'non-square',fields:{width:'720',height:'480',hspace:'8',vspace:'9'},display:'4:3'},
     {id:'square',fields:{width:'720',height:'480',hspace:'1',vspace:'1'},display:'3:2'},
   ],
   run({width,height,hspace,vspace}){
     const w=unsigned(width,'Width',1n,U32),h=unsigned(height,'Height',1n,U32),x=unsigned(hspace,'Horizontal spacing',1n,U32),
       y=unsigned(vspace,'Vertical spacing',1n,U32);
     const ratio=(a,b)=>{const d=gcd(a,b);return a/d+':'+b/d;};
     return 'Reduced pixel aspect ratio: '+ratio(x,y)+'.\nUnrotated uncropped display ratio: '+ratio(w*x,h*y)+'.';
   },expected:'Reduced pixel aspect ratio: 32:27.\nUnrotated uncropped display ratio: 16:9.'},
  {id:'mp4-stts-decode-duration-tieout',title:'MP4 stts sample count and decode duration tie-out',zh:'MP4 stts 样本量与解码时长核对',
   desc:'Sum one extracted stts time-to-sample table with sample_count × sample_delta per row. Compare totals with supplied sample count and decode ticks. Does not apply composition offsets, edits or fragmented timing.',
   zhDesc:'从一个已提取的 stts 表按逐行 sample_count × sample_delta 汇总，与给定样本数和解码 tick 比对。不包含合成偏移、编辑列表或分片时序。',
   evidence:[box,'https://github.com/abema/go-mp4/blob/master/box_types_iso14496_12.go'],
   fields:[f('table','One sample_count,sample_delta per line','90,1001\n10,2002','area'),f('count','Expected total samples','100'),f('ticks','Expected decode ticks','110000'),
     f('ordinal','Sample number to locate (optional, first = 1)','')],
   handcheckExample,
   quickDemos:{...controls({count:'4',ticks:'4000'}),
     mixedThird:{table:equalTables.mixed,count:'4',ticks:'4000',ordinal:'3'},
     uniformThird:{table:equalTables.uniform,count:'4',ticks:'4000',ordinal:'3'} },
   reviewCsv(input){
     this.run(input);
     let samples=0n,ticks=0n;
     const rows=['run,first_sample,last_sample,delta_ticks,start_tick,end_tick_exclusive'];
     for(const [count,delta] of timingRows(input.table)){
       rows.push([rows.length,samples+1n,samples+count,delta,ticks,ticks+count*delta].join(','));
       samples+=count;ticks+=count*delta;
     }
     return rows.join('\r\n')+'\r\n';
   },
   isFictionalRun({table,count,ticks}){return equalTable(table)||String(table).trim().replace(/\r\n/g,'\n')===handcheckExample.table&&String(count).trim()==='30'&&String(ticks).trim()==='30000';},
   run({table,count,ticks,ordinal}){
     const expected=unsigned(count,'Expected sample count'),duration=unsigned(ticks,'Expected duration');
     const wanted=String(ordinal??'').trim()?unsigned(ordinal,'Sample number',1n):null;
     let c=0n,t=0n,position='';
     for(const [index,[n,d]] of timingRows(table).entries()){
       if(wanted!==null&&wanted>c&&wanted<=c+n){
         const start=t+(wanted-c-1n)*d;
         position='\nSample '+wanted+' in run '+(index+1)+': decode ticks ['+start+', '+(start+d)+').'+
           (d===0n?' Zero delta: empty interval.':'');
       }
       c+=n;t+=n*d;
     }
     if(wanted!==null&&!position)position='\nSample '+wanted+' is outside the supplied stts rows.';
     return 'Table sample count: '+c+' (difference '+(c-expected)+').\nTable decode duration: '+t+' ticks (difference '+(t-duration)+').'+position;
   },expected:'Table sample count: 100 (difference 0).\nTable decode duration: 110110 ticks (difference 110).'},
  {id:'mp4-stts-decode-cadence-review',title:'MP4 stts decode cadence vs nominal frame rate',zh:'MP4 stts 解码间隔与标称帧率核对',
   desc:'Group sample deltas from a video track’s extracted stts table. Compare exact average decode samples per second with an optional nominal rate, without assuming equal durations.',
   zhDesc:'按时长汇总视频轨道已提取的 stts 样本；比较精确的平均解码样本率与可选标称帧率，不假定每帧间隔相同。',
   evidence:[box,'https://ffmpeg.org/doxygen/trunk/structAVStream.html','https://github.com/yashpatadiya1724-cmyk/handcheck/discussions/1#discussioncomment-20170594'],
   fields:[f('table','One sample_count,sample_delta per line',cadenceExample.table,'area'),f('scale','Track media timescale (ticks per second)',cadenceExample.scale),f('nominal','Nominal frames per second to compare (optional)',cadenceExample.nominal)],
   quickDemos:controls({scale:'30000',nominal:'30'}),
   isFictionalRun({table,scale}){return equalTable(table)||['18,1000\n6,2000','30,1000'].includes(String(table).trim().replace(/\r\n/g,'\n'))&&String(scale).trim()==='30000';},
   run({table,scale,nominal}){
    const hz=unsigned(scale,'Timescale',1n,U32),rate=nominalRate(nominal),counts=new Map();
    let samples=0n,ticks=0n;
    for(const [n,d] of timingRows(table)){samples+=n;ticks+=n*d;counts.set(d,(counts.get(d)||0n)+n);}
    const deltas=[...counts.keys()].sort((a,b)=>a<b?-1:a>b?1:0);
    const rateText=ticks?reduced(samples*hz,ticks)+' samples/s':'undefined (total duration is zero)';
    const compare=!rate?'Nominal rate not supplied.':!ticks?'Nominal comparison unavailable: zero total duration.':
     'Nominal '+reduced(...rate)+' fps '+(samples*hz*rate[1]===ticks*rate[0]?'equals':'does not equal')+' the aggregate decode sample rate.';
    return ['Decode samples: '+samples+'; decode ticks: '+ticks+'.','Distinct sample deltas: '+deltas.length+'. Average: '+rateText+'.',compare,
     ...deltas.slice(0,30).map(d=>d+' ticks: '+counts.get(d)+' samples.'),
     ...(deltas.length>30?['Only the first 30 delta sizes are shown.']:[]),
     ...(counts.has(0n)?['Zero-delta samples are present.']:[]),
     'Mixed decode deltas alone do not prove irregular presentation; tick rounding, composition offsets, edit lists and fragment timing are not evaluated.'].join('\n');
   },
   expected:'Decode samples: 24; decode ticks: 30000.\nDistinct sample deltas: 2. Average: 24 samples/s.\nNominal 30 fps does not equal the aggregate decode sample rate.\n1000 ticks: 18 samples.\n2000 ticks: 6 samples.\nMixed decode deltas alone do not prove irregular presentation; tick rounding, composition offsets, edit lists and fragment timing are not evaluated.'}
];
})();
