(() => {
'use strict';
const os2='https://learn.microsoft.com/en-us/typography/opentype/spec/os2';
const f=(k,l,v,type='text')=>[k,l,v,type];
const interAxes='opsz\t14\t14\t32\t\nwght\t100\t400\t900\t950';
const axisTag=/^[A-Za-z0-9]{4}$/;
function decimal1616(raw){
  const scaled=(BigInt(Math.abs(raw))*152587890625n).toString().padStart(17,'0');
  const fraction=scaled.slice(-16).replace(/0+$/,'');
  return (raw<0?'-':'')+scaled.slice(0,-16)+(fraction?'.'+fraction:'');
}
async function readSfntAxes(file){
  async function read(offset,length){
    if(!Number.isSafeInteger(file.size)||offset<0||offset+length>file.size)throw Error('The font table is truncated.');
    const data=await file.slice(offset,offset+length).arrayBuffer();
    if(data.byteLength!==length)throw Error('Could not read the complete font table.');
    return new DataView(data);
  }
  const head=await read(0,12),magic=head.getUint32(0),count=head.getUint16(4);
  if(![0x00010000,0x4f54544f].includes(magic))throw Error('Choose a single uncompressed TTF or OTF font, not WOFF, WOFF2 or a collection.');
  if(!count||count>512)throw Error('Expected 1–512 table directory entries.');
  const end=12+count*16,dir=await read(12,count*16);
  let entry;
  for(let i=0;i<count;i++){
    const p=i*16;
    if(dir.getUint32(p)!==0x66766172)continue;
    if(entry)throw Error('The font declares more than one fvar table.');
    entry=[dir.getUint32(p+8),dir.getUint32(p+12)];
  }
  if(!entry)throw Error('No fvar table found. A static font has no variable axes.');
  const [offset,length]=entry;
  if(offset<end||length<16||offset+length>file.size)throw Error('Invalid fvar table range.');
  const h=await read(offset,16);
  const first=h.getUint16(4),axes=h.getUint16(8),size=h.getUint16(10);
  if(h.getUint32(0)!==0x00010000||h.getUint16(6)!==2||first<16||!axes||axes>128||size!==20||first+axes*size>length)
    throw Error('Unsupported or incomplete fvar 1.0 axis records.');
  const values=await read(offset+first,axes*size),seen=new Set(),rows=[];
  for(let i=0;i<axes;i++){
    const p=i*size,tag=String.fromCharCode(...Array.from({length:4},(_,j)=>values.getUint8(p+j)));
    if(!axisTag.test(tag)||seen.has(tag))throw Error('Unsupported or repeated axis tag in fvar.');
    seen.add(tag);
    const parts=[4,8,12].map(n=>values.getInt32(p+n));
    if(parts[0]>parts[1]||parts[1]>parts[2])throw Error('An fvar axis has min, default and max out of order.');
    rows.push([tag,...parts.map(decimal1616),''].join('\t'));
  }
  return rows.join('\n');
}
function integer(raw,label,min,max){
  const s=String(raw??'').trim(),n=Number(s);
  if(!/^-?\d{1,10}$/.test(s)||n<min||n>max)throw Error(label+' must be an integer in '+min+'–'+max+'.');
  return n;
}
function fixed(raw,label){
  const s=String(raw??'').trim(),m=/^(-?)(\d{1,5})(?:\.(\d{1,16}))?$/.exec(s);
  if(!m)throw Error(label+' needs a decimal with up to 16 fractional digits.');
  return (m[1]?-1n:1n)*(BigInt(m[2])*10000000000000000n+BigInt((m[3]||'').padEnd(16,'0')));
}
globalThis.KitPack=[
  {id:'opentype-embedding-flags-readback',title:'OpenType embedding flags readback',zh:'OpenType 嵌入位标记核对',
   desc:'Decode one OS/2 fsType field into its stated embedding flags, including no-subsetting and bitmap-only bits. The vendor license and current authorization still control use. Never edits a font or resolves conflicting flags.',
   zhDesc:'解读 OS/2 fsType 字段，包括禁止子集及仅位图嵌入标记。实际使用仍以厂商许可为准；不修改字体，也不替冲突标记选一种许可。',
   evidence:[os2+'#fstype'],
   fields:[f('flags','fsType decimal or 0x-prefixed hex','0x0104')],
   run({flags}){
     const raw=String(flags??'').trim();
     if(!/^(?:0x[0-9a-f]{1,4}|\d{1,5})$/i.test(raw)||Number(raw)>65535)throw Error('Enter a 16-bit integer in decimal or 0x-prefixed hex.');
     const n=Number(raw),label={0:'Installable',2:'Restricted license',4:'Preview & Print',8:'Editable'};
     const reserved=n&0xfcf1,v=n&14;
     const out=['Declared embedding level: '+(label[v]||'multiple usage bits; no single level selected')+'.'];
     if(reserved)out.push('Reserved bits set: 0x'+reserved.toString(16).toUpperCase().padStart(4,'0')+'. Review the exporter.');
     if(n&256)out.push('No subsetting is set.');
     if(n&512)out.push('Bitmap embedding only is set.');
     out.push('Check the actual font license before embedding.');
     return out.join('\n');
   },
   expected:'Declared embedding level: Preview & Print.\nNo subsetting is set.\nCheck the actual font license before embedding.'},
  {id:'variable-font-instance-coordinate-review',title:'Variable font instance coordinate review',zh:'可变字体实例坐标复核',
   desc:'Check requested variable font coordinates against fvar limits. Read axis records from a local TTF or OTF, or paste TSV. No uploads, remapping, render or CSS checks.',
   zhDesc:'从本地 TTF／OTF 读取 fvar 轴界限，也可粘贴 TSV，再核对申请坐标。不上传，不做重映射、渲染或 CSS 检查。',
   evidence:['https://learn.microsoft.com/en-us/typography/opentype/spec/fvar#instancerecord'],
   interAxes,readSfntAxes,
   fields:[f('axes','TSV: tag, min, default, max, requested','wght\t100\t400\t900\t950\nwdth\t75\t100\t125\t\nopsz\t8\t14\t72\t14','area')],
   run({axes}){
     const s=String(axes??'');
     if(!s.trim()||s.length>20000)throw Error('Paste a nonempty coordinate list within 20,000 characters.');
     const seen=new Set(),out=[];
     s.split(/\r\n?|\n/).forEach((line,i)=>{
       if(!line.trim())return;
       const cells=line.split('\t').map(v=>v.trim()),tag=cells[0];
       if(cells.length!==5||!axisTag.test(tag))throw Error('Line '+(i+1)+' needs five TSV columns and a four-character alphanumeric axis tag.');
       if(seen.has(tag))throw Error('Line '+(i+1)+' repeats the axis tag '+tag+'.');
       seen.add(tag);
       const a=fixed(cells[1],tag+' minimum'),b=fixed(cells[2],tag+' default'),c=fixed(cells[3],tag+' maximum');
       if(a>b||b>c)throw Error(tag+' requires min ≤ default ≤ max.');
       if(!cells[4]){out.push(tag+': not requested; use default '+cells[2]+'.');return;}
       const n=fixed(cells[4],tag+' requested value');
       out.push(tag+': '+(n<a?'requested value below minimum':n>c?'requested value above maximum':'requested value is in range')+'.');
     });
     return out.join('\n');
   },
   expected:'wght: requested value above maximum.\nwdth: not requested; use default 100.\nopsz: requested value is in range.'},
  {id:'woff2-header-length-readback',title:'WOFF2 header length readback',zh:'WOFF2 头部文件长度核对',
   desc:'Check a WOFF2 header’s declared total length against the actual complete file size and its reported compressed data length. Do not use the decoded totalSfntSize. This does not unpack the font or check the table directory.',
   zhDesc:'比较 WOFF2 头部声明总字节数、完整文件长度及压缩数据长度。不要填解压后 totalSfntSize；不解包或校验目录。',
   evidence:['https://www.w3.org/TR/WOFF2/#woff20Header'],
   fields:[f('length','Header length (total WOFF2 bytes)','20480'),f('observed','Measured full file bytes','20452'),f('compressed','Header totalCompressedSize','20380'),f('tables','Header numTables (optional, byte 12)','')],
   run({length,observed,compressed,tables}){
     const declared=integer(length,'Header length',48,4294967295),actual=integer(observed,'Measured full size',1,4294967295);
     const payload=integer(compressed,'Compressed data length',1,4294967295);
     const count=String(tables??'').trim()?integer(tables,'Header numTables',1,65535):null;
     const floor=2*(count??1);
     const room=actual-48-payload;
     const minimum=count===null?'At least one table needs 2 bytes.':'Minimum directory space for '+count+' table(s): '+floor+' bytes.';
     const detail=room<0?'The fixed header plus compressed data alone cannot fit in the measured file.':
       'Space after subtracting header and compressed data: '+room+' bytes.';
     const verdict=room<floor?'The table directory cannot fit in the measured file.':
       'The minimum fits. Actual directory size, optional blocks and font validity are not checked.';
     return 'Header minus measured length: '+(declared>actual?'+':'')+(declared-actual)+' bytes.\n'+
       detail+'\n'+minimum+'\n'+verdict+
       (actual!==declared&&declared<48+payload+floor?'\nThe declared length is too small for these fields.':'');
   },
   expected:'Header minus measured length: +28 bytes.\nSpace after subtracting header and compressed data: 24 bytes.\nAt least one table needs 2 bytes.\nThe minimum fits. Actual directory size, optional blocks and font validity are not checked.'},
  {id:'opentype-windows-glyph-clip-review',title:'OpenType Windows glyph clip review',zh:'OpenType Windows 字形裁切复核',
   desc:'Compare one glyph’s vertical bounds in font units to the OS/2 Windows clipping region above and below the baseline. Useful where a receiving app uses usWinAscent and usWinDescent; not a line-spacing, shaping, or renderer test.',
   zhDesc:'用字体单位把一个字形的垂直包围盒与 OS/2 Windows 基线上下裁切界限比对。仅适用于采用该界限的接收端，不实测行距、排版或渲染。',
   evidence:[os2+'#uswinascent',os2+'#uswindescent'],
   fields:[f('ascent','usWinAscent','800'),f('descent','usWinDescent (positive extent)','200'),f('min','Glyph yMin','-235'),f('max','Glyph yMax','790')],
   run({ascent,descent,min,max}){
     const a=integer(ascent,'Windows ascent',0,65535),b=integer(descent,'Windows descent',0,65535);
     const lo=integer(min,'Glyph yMin',-32768,32767),hi=integer(max,'Glyph yMax',-32768,32767);
     if(lo>hi)throw Error('Glyph yMin cannot exceed yMax.');
     function edge(label,n){return label+': '+(n<0?'extends '+(-n)+' font units past the clip boundary.':n+' font units inside the clip boundary.');}
     return edge('Top',a-hi)+'\n'+edge('Bottom',lo+b);
   },
   expected:'Top: 10 font units inside the clip boundary.\nBottom: extends 35 font units past the clip boundary.'}
];
})();
