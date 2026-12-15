(() => {
'use strict';
const png='https://www.w3.org/TR/png-3/',pack=[];globalThis.KitPack=pack;
const sig='89504E470D0A1A0A',iend='0000000049454E44AE426082';
const depth={0:[1,2,4,8,16],2:[8,16],3:[1,2,4,8],4:[8,16],6:[8,16]},channels={0:1,2:3,3:1,4:2,6:4};
function add(id,title,zh,desc,zhDesc,anchor,label,example,parse,run,expected){
 pack.push({id,title,zh,desc,zhDesc,evidence:[png+'#'+anchor],fields:[['data',label,typeof example==='string'?example:JSON.stringify(example,null,2),'area']],run({data}){if(typeof data!=='string'||!data.trim()||data.length>48000)throw Error('Paste data within 48,000 characters.');return run(parse(data));},expected});
}
const json=JSON.parse;
function obj(x){if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Provide a JSON object.');return x;}
function arr(x){if(!Array.isArray(x)||x.length>1000)throw Error('Provide an array of at most 1,000 values.');return x;}
function int(x,max=2147483647,min=0){if(!Number.isSafeInteger(x)||x<min||x>max)throw Error('Expected an integer from '+min+' through '+max+'.');return x;}
function layout(x){obj(x);const {type,bits}=x;if(!Number.isInteger(type)||!Object.hasOwn(depth,type)||!depth[type].includes(bits))throw Error('Unsupported PNG color type / bit depth pair.');return channels[type]*bits;}
function bytes(s){const t=s.replace(/\s+/g,'');if(!/^(?:[\da-f]{2})+$/i.test(t))throw Error('Enter complete hex bytes.');return Uint8Array.from(t.match(/../g),x=>parseInt(x,16));}
function name(t){if(typeof t!=='string'||!(/^[A-Za-z]{4}$/).test(t))throw Error('Use four-letter ASCII chunk names.');return t;}
function hx(n){return n.toString(16).toUpperCase().padStart(8,'0');}
function crc(a){let c=-1;for(const v of a){c^=v;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xEDB88320:0);}return (c^-1)>>>0;}
const findings=a=>a.length?'Findings: '+a.length+'.\n'+a.slice(0,60).join('\n'):'No findings for this check.';
const srgbFallbackChroma=[31270,32900,64000,33000,30000,60000,15000,6000];
const chromaNames=['white x','white y','red x','red y','green x','green y','blue x','blue y'];
add('png-srgb-fallback-color-consistency','PNG sRGB fallback color consistency','PNG sRGB 回退色彩一致性核对',
 'Compare copied gAMA and cHRM integers with the standard sRGB fallback values. Distinguishes absent chunks from mismatches; does not predict rendering.',
 '将抄录的 gAMA、cHRM 整数与标准 sRGB 回退值核对，区分缺少声明与值不一致；不预测显示效果。','11sRGB',
 'Copied JSON: sRGB intent (0–3), gAMA integer, cHRM integers (white, red, green, blue; x then y), null for an absent chunk',
 {srgbIntent:0,gama:50000,chrm:srgbFallbackChroma},json,x=>{
   obj(x);
   if(x.srgbIntent!==null)int(x.srgbIntent,3);
   if(x.gama!==null)int(x.gama,4294967295,1);
   if(x.chrm!==null){
     if(!Array.isArray(x.chrm)||x.chrm.length!==chromaNames.length)throw Error('Provide eight cHRM integers or null.');
     x.chrm.forEach(v=>int(v,4294967295));
   }
   if(x.srgbIntent===null)return 'No sRGB chunk declared. No sRGB fallback comparison.';
   const gamma=x.gama===null?'gAMA absent (recommended for fallback compatibility).':x.gama===45455
     ?'gAMA matches the sRGB fallback (45455).':'gAMA '+x.gama+' differs from the sRGB fallback (45455).';
   const mismatches=x.chrm?.flatMap((v,i)=>v===srgbFallbackChroma[i]?[]:[chromaNames[i]+' '+v+' (expected '+srgbFallbackChroma[i]+')']);
   const chroma=x.chrm===null?'cHRM absent (optional).':mismatches.length
     ?'cHRM differences: '+mismatches.join('; ')+'.':'cHRM matches all eight sRGB fallback values.';
   return gamma+'\n'+chroma;
 },'gAMA 50000 differs from the sRGB fallback (45455).\ncHRM matches all eight sRGB fallback values.');
add('png-chunk-byte-span-walk','PNG chunk byte span walk','PNG 块字节区间遍历','Walk copied PNG hex from the signature through complete chunk records. Reports truncation and offsets without checking CRC or interpreting images.','从签名遍历完整块记录，报告截断和偏移，不核对 CRC 或解释图像。','x5-3-chunk-layout','PNG stream or complete chunk prefix starting with the signature (hex)',sig+iend,bytes,a=>{
 if(a.length<8||Array.from(a.slice(0,8),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase()!==sig)throw Error('Missing PNG signature.');
 const d=new DataView(a.buffer),out=[];let p=8,n=0;while(p<a.length){if(p+12>a.length)throw Error('Truncated chunk record at '+p+'.');const len=d.getUint32(p),type=name(String.fromCharCode(...a.slice(p+4,p+8))),end=p+12+len;if(len>2147483647||end>a.length)throw Error('Length crosses supplied bytes at '+p+'.');n++;if(out.length<60)out.push(type+': ['+p+', '+end+'), data '+len+' byte(s).');p=end;}
 return 'Complete chunks: '+n+'.'+(out.length?'\n'+out.join('\n'):'');},'Complete chunks: 1.\nIEND: [8, 20), data 0 byte(s).');
add('png-single-chunk-crc32-readback','PNG single chunk CRC-32 readback','PNG 单块 CRC-32 核对','Compute PNG CRC-32 over a copied chunk type plus payload, then compare against its stored checksum.','按 PNG 算法计算块名和数据的 CRC-32，与记录值比较。','5CRC-algorithm','Length, chunk name, payload and CRC of one complete chunk (hex)',iend,bytes,a=>{
 if(a.length<12)throw Error('Incomplete chunk.');
 const d=new DataView(a.buffer,a.byteOffset,a.byteLength),n=d.getUint32(0);
 if(n>2147483647||n!==a.length-12)throw Error('Length does not match a single chunk.');
 const type=name(String.fromCharCode(...a.slice(4,8)));
 const actual=crc(a.subarray(4,n+8)),stored=d.getUint32(n+8),notes=[];
 if(actual!==stored&&actual===d.getUint32(n+8,true))
   notes.push('Reversing the four stored CRC bytes would match. Check their byte order; PNG stores the CRC most significant byte first.');
 if(type==='gAMA'){
   if(n!==4)notes.push('gAMA needs exactly four data bytes.');
   else{
     const value=d.getUint32(8);
     notes.push(value&&value<=2147483647?'gAMA payload: '+value+' (image gamma '+(value/100000).toFixed(5)+').':'Invalid gAMA value: expected 1 through 2147483647.');
   }
 }
 notes.push('Computed '+hx(actual)+'; stored '+hx(stored)+'. '+(actual===stored?'Match.':'Mismatch.'));
 return notes.join('\n');
},'Computed AE426082; stored AE426082. Match.');
const gammaControls={
 gammaOriginal:{data:'00000004 67414D41 0000B18F 0BFC6105'},
 gammaStale:{data:'00000004 67414D41 00008FB1 0BFC6105'},
 gammaUpdated:{data:'00000004 67414D41 00008FB1 8B5867D3'},
 gammaReversed:{data:'00000004 67414D41 0000B18F 0561FC0B'}
};
const compactHex=value=>String(value).replace(/\s/g,'').toUpperCase();
Object.assign(pack.at(-1),{
 quickDemos:gammaControls,
 isFictionalRun:({data})=>Object.values(gammaControls).some(x=>compactHex(x.data)===compactHex(data))
});
add('png-critical-chunk-order-review','PNG critical chunk order review','PNG 关键块顺序检查','Review the extracted sequence for IHDR and IEND endpoints, required contiguous IDATs, and PLTE position. Does not validate ancillary ordering.','检查 IHDR 和 IEND 首尾、IDAT 连续以及 PLTE 位置，不校验辅助块顺序。','x5-6-chunk-ordering','Array of chunk names in stream order',['IHDR','IDAT','tEXt','IDAT','IEND'],json,x=>{const a=arr(x).map(name),out=[];for(const [k,ok] of [['IHDR',a[0]==='IHDR'],['IEND',a.at(-1)==='IEND']])if(!ok||a.filter(y=>y===k).length!==1)out.push(k+' must appear once at its required endpoint.');const i=a.indexOf('IDAT'),j=a.lastIndexOf('IDAT'),p=a.indexOf('PLTE');if(i<0)out.push('IDAT is absent.');else if(a.slice(i,j+1).some(y=>y!=='IDAT'))out.push('IDAT chunks must be contiguous.');if(p>=0&&(a.lastIndexOf('PLTE')!==p||i>=0&&p>i))out.push('PLTE may appear once, before IDAT.');return findings(out);},'Findings: 1.\nIDAT chunks must be contiguous.');
function describeType(type){
 const [ancillary,privateBit,reserved,copy]=[...type].map(c=>c===c.toLowerCase());
 const lines=[type+': '+(ancillary?'Ancillary':'Critical')+'; '+(privateBit?'private':'public')+
  '; reserved bit '+Number(reserved)+'; safe-to-copy bit '+Number(copy)+'.'];
 if(reserved)lines.push('Nonconforming in PNG 3: the third letter must be uppercase.');
 if(!ancillary){
  if(copy)lines.push('Invalid critical type: the fourth letter must be uppercase.');
  lines.push('If unrecognized, a PNG editor must stop. Do not copy or discard it and continue.');
 }else if(!reserved){
  lines.push(copy?'If unknown, it may be copied even after critical edits. Preserve ordering rules.':
   'If unknown, do not copy after critical edits. Ancillary-only edits permit copying.');
 }
 return lines.join('\n');
}
function typeReport(text){
 const types=text.trim().split(/\s+/);
 if(types.length>100)throw Error('Use up to 100 chunk names.');
 return types.map((t,i)=>{
  if(!/^[A-Za-z]{4}$/.test(t))throw Error('Name '+(i+1)+': use four ASCII letters, preserving case.');
  return describeType(t);
 }).join('\n\n');
}
add('png-chunk-type-property-bits','PNG chunk name property bits','PNG 块名称属性位读取','Decode PNG chunk names and check what an editor should do if a type is unknown. No registry lookup or file validation.','按名称大小写解读 PNG 块类型和编辑规则，不查询注册表或验证文件。','x5-4-chunk-naming-conventions','Chunk names (four ASCII letters each, separated by spaces or new lines)','vpAg',x=>x,typeReport,describeType('vpAg'));
const typeTool=pack.at(-1);
typeTool.quickDemos={chunkFlags:{data:'vpAg\nvpAG\nVpAg\nVpaG'}};
typeTool.isFictionalRun=({data})=>['vpAg','vpAg vpAG VpAg VpaG'].includes(String(data).trim().split(/\s+/).join(' '));
add('png-noninterlaced-filtered-byte-budget','PNG non-interlaced filtered byte budget','PNG 非交错过滤后字节量','Compute uncompressed scanline storage including packed samples and the filter marker, for interlace method 0 only.','仅针对非交错图像计算解压后的逐行字节量，包括打包样本和过滤标记。','7Filtering','Object with width, height, color type and bits per sample',{width:13,height:2,type:0,bits:1},json,x=>{const n=BigInt(layout(x)),w=BigInt(int(x.width,2147483647,1)),h=BigInt(int(x.height,2147483647,1)),row=(w*n+7n)/8n;return 'Pixel bytes per row: '+row+'. Filtered bytes per row: '+(row+1n)+'. Total: '+(row+1n)*h+'.';},'Pixel bytes per row: 2. Filtered bytes per row: 3. Total: 6.');
add('png-adam7-pass-coverage-review','PNG Adam7 pass coverage review','PNG Adam7 各遍尺寸核对','Compute pass dimensions and filtered byte totals using the seven Adam7 grids. Empty passes have no scanlines.','按七个 Adam7 网格计算各遍尺寸与过滤后字节量，空遍无扫描行。','x8-1-interlace-methods','Object with width, height, type and bits (interlaced PNG)',{width:2,height:2,type:0,bits:8},json,x=>{const b=BigInt(layout(x)),w=int(x.width,2147483647,1),h=int(x.height,2147483647,1),steps=[[0,0,8,8],[4,0,8,8],[0,4,4,8],[2,0,4,4],[0,2,2,4],[1,0,2,2],[0,1,1,2]];let total=0n;const out=steps.map(([ox,oy,sx,sy],i)=>{const a=Math.max(0,Math.ceil((w-ox)/sx)),z=Math.max(0,Math.ceil((h-oy)/sy)),n=a&&z?((BigInt(a)*b+7n)/8n+1n)*BigInt(z):0n;total+=n;return 'Pass '+(i+1)+': '+(n?a+'x'+z+', '+n+' bytes.':'empty.');});return out.join('\n')+'\nTotal: '+total+' bytes.';},'Pass 1: 1x1, 2 bytes.\nPass 2: empty.\nPass 3: empty.\nPass 4: empty.\nPass 5: empty.\nPass 6: 1x1, 2 bytes.\nPass 7: 2x1, 3 bytes.\nTotal: 7 bytes.');
add('png-plte-entry-capacity-review','PNG PLTE entry capacity review','PNG PLTE 调色板容量核对','Compare PLTE payload length with RGB triplets and the indexed bit-depth capacity. Use null when PLTE is absent.','根据 RGB 三元组与索引位深核对 PLTE 数据长度；缺少 PLTE 用 null。','11PLTE','Object with type, bits and PLTE byte length or null',{type:3,bits:2,length:15},json,x=>{layout(x);if(x.length===null)return x.type===3?'Indexed color requires PLTE.':'PLTE is absent and not required.';const n=int(x.length);if(x.type===0||x.type===4)return 'PLTE is not allowed for this color type.';if(n<3||n>768||n%3)return 'PLTE must contain 1 through 256 complete RGB triplets.';const entries=n/3,cap=x.type===3?2**x.bits:256;return entries+' entries; capacity '+cap+'. '+(entries>cap?'Too many entries.':'Fits.');},'5 entries; capacity 4. Too many entries.');
add('png-trns-payload-shape-review','PNG tRNS payload shape review','PNG tRNS 透明数据形状检查','Open an indexed PNG to compare its tRNS alpha byte count to its palette. Copied chunk lengths also work for other PNG color types.','本地打开索引色 PNG，核对 tRNS 的透明度字节数与调色板项数；也支持手填其他色彩类型的块长度。','11tRNS','Copied JSON: type, bits, length (null if absent) and paletteEntries (indexed color only)',{type:3,bits:4,length:8,paletteEntries:7},json,x=>{layout(x);const p=x.type===3?int(x.paletteEntries,2**x.bits,1):null;if(x.length===null)return 'No optional tRNS before image data. No tRNS payload to compare.';const n=int(x.length);if(x.type===4||x.type===6)return 'tRNS is forbidden when the color type has an alpha channel.';if(p!==null)return n>p?'tRNS length exceeds palette entry count.':'Palette entries without a tRNS byte: '+(p-n)+' (opaque).';const e=x.type===0?2:6;return n===e?'Expected tRNS length: '+e+' bytes. Match.':'Expected '+e+' tRNS bytes, got '+n+'.';},'tRNS length exceeds palette entry count.');
const transparencyTool=pack.at(-1);
add('png-sbit-channel-range-review','PNG sBIT channel range review','PNG sBIT 通道有效位检查','Compare copied sBIT values and channel count with the stored bit depth. Indexed samples use palette depth 8, not index depth.','校对 sBIT 值和通道数；索引色以调色板 8 位深度为准。','11sBIT','Object with type, bits and sbit integer array',{type:3,bits:2,sbit:[5,6,8]},json,x=>{layout(x);const a=arr(x.sbit),n=x.type===3?3:channels[x.type],m=x.type===3?8:x.bits;return a.length!==n?'Expected '+n+' sBIT value(s).':findings(a.flatMap((v,i)=>{int(v,255);return v<1||v>m?['Channel '+(i+1)+' must be in 1..'+m+'.']:[];}));},'No findings for this check.');
add('png-filtered-scanline-byte-reconstruction','PNG filtered scanline byte reconstruction','PNG 扫描行过滤字节还原','Reverse one PNG filter with supplied bytes-per-pixel and prior decoded row. Operates on bytes, not unpacked pixel samples.','用每像素字节宽度和已解码上一行反解一个 PNG 过滤行，不拆包像素样本。','9Filter-types','Object with filter (0–4), bpp, row bytes and previous decoded row or null',{filter:1,bpp:1,row:[100,20,240],previous:null},json,x=>{obj(x);const f=int(x.filter,4),bpp=int(x.bpp,8,1),row=arr(x.row).map(y=>int(y,255)),prior=x.previous===null?null:arr(x.previous).map(y=>int(y,255));if(!row.length||prior&&prior.length!==row.length)throw Error('Rows must be nonempty and equally long when both are supplied.');const out=[];for(let i=0;i<row.length;i++){const l=out[i-bpp]??0,u=prior?.[i]??0,c=prior?.[i-bpp]??0,p=l+u-c,dl=Math.abs(p-l),du=Math.abs(p-u),dc=Math.abs(p-c);const v=[0,l,u,Math.floor((l+u)/2),dl<=du&&dl<=dc?l:du<=dc?u:c][f];out.push((row[i]+v)&255);}return 'Unfiltered bytes: '+out.join(', ')+'.';},'Unfiltered bytes: 100, 120, 104.');
add('apng-sequence-number-continuity','APNG sequence number continuity','APNG 共用块序号连续检查','Check that copied fcTL and fdAT sequence numbers share one zero-based, uninterrupted sequence.','检查 fcTL 和 fdAT 是否共用从零开始且不跳号的序号。','fcTL-chunk','Sequence numbers from fcTL and fdAT chunks in stream order',[0,1,3],json,x=>{const a=arr(x);if(!a.length)throw Error('Provide at least one sequence number.');return findings(a.flatMap((v,i)=>int(v)===i?[]:['Sequence row '+(i+1)+': expected '+i+', got '+v+'.']));},'Findings: 1.\nSequence row 3: expected 2, got 3.');
function u32(n){return [n>>>24,(n>>>16)&255,(n>>>8)&255,n&255];}
function chunk(type,payload){
 const data=[...type].map(c=>c.charCodeAt(0)).concat(payload);
 return [...u32(payload.length),...data,...u32(crc(data))];
}
const red=[120,156,99,248,207,192,0,0,3,1,1,0],green=[120,156,99,96,248,207,0,0,2,2,1,0],blue=[120,156,99,96,96,248,15,0,1,3,1,0];
function indexedFixture(index,alpha){
 return [...bytes(sig),...chunk('IHDR',[...u32(1),...u32(1),1,3,0,0,0]),
   ...chunk('PLTE',[235,229,217,30,39,52]),...(index===null?[]:chunk('bKGD',[index])),...(alpha===undefined?[]:chunk('tRNS',alpha)),
   ...chunk('IDAT',[120,156,99,96,0,0,0,2,0,1]),...bytes(iend)];
}
const backgroundFixtures=[indexedFixture(2),indexedFixture(1)];
function readIndexedPaletteChunk(b, target='bKGD'){
 if(!bytes(sig).every((v,i)=>v===b[i]))throw Error('Open an indexed-color PNG.');
 if(b.length<33)throw Error('Truncated PNG header.');
 const d=new DataView(b.buffer,b.byteOffset,b.byteLength);
 let p=8,n=0,paletteEntries,reading=null,bitDepth;
 while(p+12<=b.length){
   if(++n>20000)throw Error('The pre-image chunk limit was reached.');
   const len=d.getUint32(p),start=p+8,end=start+len;
   if(len>2147483647||end+4>b.length)throw Error('Truncated PNG chunk.');
   const type=name(String.fromCharCode(...b.subarray(p+4,start)));
   if((n===1&&(type!=='IHDR'||len!==13))||(type==='IHDR'&&n!==1))throw Error('Expected one leading 13-byte IHDR.');
   if((type==='PLTE'&&len>768)||(type===target&&(target==='bKGD'?len!==1:len>256)))throw Error('Invalid '+type+' payload length.');
   if((type==='IHDR'||type==='PLTE'||type===target)&&crc(b.subarray(p+4,end))!==d.getUint32(end))throw Error(type+' checksum does not match.');
   if(type==='IHDR'){
     bitDepth=b[start+8];
     if(b[start+9]!==3||!depth[3].includes(bitDepth))throw Error('This check accepts indexed-color PNGs with a legal index bit depth.');
   }else if(type==='PLTE'){
     if(paletteEntries!==undefined||len%3||len<3||len>3*2**bitDepth)throw Error('Expected one complete palette that fits the indexed bit depth.');
     paletteEntries=len/3;
   }else if(type===target){
     if(paletteEntries===undefined||reading!==null)throw Error('Expected at most one '+target+' after PLTE.');
     reading=target==='bKGD'?b[start]:len;
   }else if(type==='IDAT'){
     if(paletteEntries===undefined)throw Error('Indexed PNG requires PLTE before IDAT.');
     return target==='bKGD'?{paletteEntries,backgroundIndex:reading}:{type:3,bits:bitDepth,length:reading,paletteEntries};
   }else if(type==='IEND')break;
   p=end+4;
 }
 throw Error('The first complete IDAT was not found.');
}
const backgroundSummary='Palette entries: 2. Suggested background index: 2. Index is outside PLTE (valid: 0–1).';
add('png-indexed-background-index-review','PNG indexed background palette check','PNG 索引色背景项核对',
 'Check whether the optional bKGD background index refers to an actual entry in the indexed PNG palette. This does not render, flatten or change the image.',
 '检查索引色 PNG 可选 bKGD 背景项是否指向实际调色板项。不渲染、不合成、不修改图片。','11bKGD',
 'Copied palette entry count and zero-based background index (null when absent)',{paletteEntries:2,backgroundIndex:2},json,x=>{
   obj(x);const count=int(x.paletteEntries,256,1),index=x.backgroundIndex;
   const start='Palette entries: '+count+'. ';
   if(index===null)return start+'No optional bKGD before image data. No background index to compare.';
   int(index,255);
   return start+'Suggested background index: '+index+'. '+(index<count?'Index exists in PLTE.':'Index is outside PLTE (valid: 0–'+(count-1)+').');
 },backgroundSummary);
Object.assign(pack.at(-1),{
 evidence:[png+'#11bKGD',png+'#11PLTE','https://github.com/pnggroup/libpng/blob/v1.6.53/pngrutil.c'],
 backgroundFixtures,
 async readLocal(file){
   if(!file.size||file.size>8*1024*1024)throw Error('Choose one nonempty PNG up to 8 MiB.');
   const b=new Uint8Array(await file.arrayBuffer());
   return JSON.stringify(readIndexedPaletteChunk(b),null,2);
 },
 isFictionalRun({data}){try{const x=json(data);return x?.paletteEntries===2&&(x.backgroundIndex===1||x.backgroundIndex===2);}catch{return false;}}
});
Object.assign(transparencyTool,{
 transparencyFixtures:[indexedFixture(null,[0]),indexedFixture(null,[0,255])],
 async readLocal(file){
   if(!file.size||file.size>8*1024*1024)throw Error('Choose one nonempty PNG up to 8 MiB.');
   return JSON.stringify(readIndexedPaletteChunk(new Uint8Array(await file.arrayBuffer()),'tRNS'),null,2);
 },
 isFictionalRun({data}){try{const x=json(data);return x?.type===3&&x.bits===1&&x.paletteEntries===2&&(x.length===1||x.length===2);}catch{return false;}}
});
function apngFixture(included,plays=1){
 const control=n=>chunk('fcTL',[...u32(n),...u32(1),...u32(1),...u32(0),...u32(0),0,10,0,100,0,0]);
 const frame=(n,pixels)=>chunk('fdAT',[...u32(n),...pixels]);
 return [...bytes(sig),...chunk('IHDR',[...u32(1),...u32(1),8,2,0,0,0]),...chunk('acTL',[...u32(2),...u32(plays)]),
   ...(included?[...control(0),...chunk('IDAT',red),...control(1),...frame(2,green)]
     :[...chunk('IDAT',red),...control(0),...frame(1,green),...control(2),...frame(3,blue)]),...bytes(iend)];
}
const apngFixtures=[apngFixture(true),apngFixture(false),apngFixture(true,3)];
function apngReadback(b){
 if(b.length<33||!bytes(sig).every((n,i)=>n===b[i]))throw Error('Open a complete PNG file.');
 const view=new DataView(b.buffer,b.byteOffset,b.byteLength);
 let p=8,n=0,frames=0,declared=null,numPlays=null,defaultInAnimation=null,idat=false,ended=false;
 let firstFcTL=null,firstIDAT=null;
 while(p<b.length){
   if(++n>20000)throw Error('Use a PNG with up to 20,000 chunks.');
   if(p+12>b.length)throw Error('Truncated PNG chunk.');
   const size=view.getUint32(p),start=p+8,end=start+size;
   if(end+4>b.length)throw Error('PNG chunk length exceeds the file.');
   const type=name(String.fromCharCode(...b.subarray(p+4,start)));
   if(n===1&&(type!=='IHDR'||size!==13))throw Error('PNG must start with a 13-byte IHDR.');
   if(type==='acTL'||type==='fcTL'){
     if(size!==(type==='acTL'?8:26)||crc(b.subarray(p+4,end))!==view.getUint32(end))
       throw Error(type+' length or CRC is invalid; no frame result produced.');
     if(type==='acTL'){
       if(declared!==null||idat)throw Error('Expected one acTL before the first IDAT.');
       declared=view.getUint32(start);
       numPlays=view.getUint32(start+4);
       if(!declared)throw Error('acTL declares zero frames.');
     }else{
       if(declared===null||(!idat&&frames>0))throw Error('Frame control occurs in an unsupported order.');
       // The leading IHDR payload starts at byte 16. A frame backed by IDAT
       // uses that entire canvas, unlike later frames, which can use regions.
       if(!idat&&(view.getUint32(start+4)!==view.getUint32(16)||view.getUint32(start+8)!==view.getUint32(20)
         ||view.getUint32(start+12)!==0||view.getUint32(start+16)!==0))
         throw Error('Default-image fcTL must match the IHDR width and height and have zero offsets.');
       if(!frames)firstFcTL=p;
       frames++;
     }
   }else if(type==='IDAT'&&!idat){
     idat=true;firstIDAT=p;defaultInAnimation=frames===1;
   }else if(type==='fdAT'&&(!idat||!frames)){
     throw Error('Animation image data occurs before its frame control or default image.');
   }else if(type==='IEND'){
     if(size)throw Error('IEND must have an empty payload.');
     ended=true;break;
   }
   p=end+4;
 }
 if(!ended||!idat)throw Error('Expected IDAT and a complete IEND.');
 if(declared===null)throw Error('This PNG has no acTL before IDAT; no APNG frame count was read.');
 return {numFrames:declared,frameControlCount:frames,numPlays,defaultInAnimation:frames?defaultInAnimation:null,firstFcTL,firstIDAT,
   fictional:apngFixtures.some(a=>a.length===b.length&&a.every((v,i)=>v===b[i]))};
}
add('apng-animation-control-frame-count-review','APNG frame count and default image check','APNG 动画帧数与默认图核对','Open an APNG or paste copied counts. Compare acTL with fcTL and check whether the PNG default image participates in animation.','打开 APNG 或粘贴块计数，对照 acTL 与 fcTL，判断 PNG 默认图是否计入动画。','acTL-chunk','Object with numFrames and observed frameControlCount',{numFrames:3,frameControlCount:2},json,x=>{
 obj(x);const n=int(x.numFrames,4294967295,1),c=int(x.frameControlCount,4294967295);
 const role=typeof x.defaultInAnimation==='boolean'?'\nPNG default image: '+(x.defaultInAnimation?'counts as animation frame 1.':'fallback only; not part of the animation.'):'';
 const plays=Object.hasOwn(x,'numPlays')?int(x.numPlays,4294967295):null;
 let order='';
 if(Object.hasOwn(x,'firstIDAT')){
   const image=int(x.firstIDAT,8*1024*1024-12,8);
   const frame=x.firstFcTL===null&&c===0?null:int(x.firstFcTL,8*1024*1024-12,8);
   if(frame!==null&&(frame===image||c===0||(typeof x.defaultInAnimation==='boolean'&&x.defaultInAnimation!==(frame<image))))
     throw Error('Chunk positions disagree with the frame count or default-image role.');
   order='\nChunk starts (0-based bytes): first fcTL '+(frame===null?'not found':frame)+
     '; first IDAT '+image+'.';
 }
 return 'Declared frames: '+n+'. Observed fcTL: '+c+'. '+(n===c?'Match.':'Mismatch.')+role+order+
  (plays===null?'':'\nAPNG acTL num_plays: '+plays+(plays===0?' (unlimited by declaration).':plays===1?' (one play by declaration).':' ('+plays+' total plays by declaration).'));
},'Declared frames: 3. Observed fcTL: 2. Mismatch.');
Object.assign(pack.at(-1),{
 evidence:[png+'#acTL-chunk',png+'#fcTL-chunk','https://github.com/google/wuffs/issues/300'],
 apngFixtures,
 quickDemos:Object.fromEntries(['defaultInAnimation','defaultAsFallback'].map((key,i)=>
   [key,{data:JSON.stringify(apngReadback(Uint8Array.from(apngFixtures[i])),null,2)}])),
 async readLocal(file){
   if(!file.size||file.size>8*1024*1024)throw Error('Choose one nonempty PNG up to 8 MiB.');
   return JSON.stringify(apngReadback(new Uint8Array(await file.arrayBuffer())),null,2);
 },
 isFictionalRun({data}){try{const x=json(data);return x?.fictional===true||(x?.numFrames===3&&x.frameControlCount===2&&Object.keys(x).length===2);}catch{return false;}}
});
})();
