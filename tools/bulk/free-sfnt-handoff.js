(() => {
'use strict';
const spec='https://learn.microsoft.com/en-us/typography/opentype/spec/';
const f=(k,l,v,t='text')=>[k,l,v,t];
const q=JSON.stringify, uint=(x,n)=>Number.isSafeInteger(x)&&x>=0&&x<=n;
const tag=s=>typeof s==='string'&&/^[ -~]{4}$/.test(s);
function n(raw,label,max=0xFFFFFFFF){
 const s=String(raw??'').trim(),v=Number(s);if(!/^\d+$/.test(s)||!uint(v,max))throw Error(label+' must be an integer from 0 through '+max+'.');return v;
}
function arr(raw,label,valid,cap=10000){
 const s=String(raw??'');let o;if(!s.length||s.length>200000)throw Error('Supply '+label+' as JSON, at most 200,000 characters.');
 try{o=JSON.parse(s);}catch(_){throw Error('Use valid JSON for '+label+'.');}
 if(!Array.isArray(o)||o.length>cap||!o.every(valid))throw Error('Invalid '+label+' array.');return o;
}
function hex(raw,max=65536){
 const s=String(raw??'').trim();if(!s.length||s.length>max*3||!/^[A-Fa-f0-9\s]+$/.test(s))throw Error('Paste bounded hexadecimal bytes.');
 const a=s.replace(/\s/g,'');if(a.length%2||a.length>max*2)throw Error('Supply complete two-digit hex bytes.');
 return Uint8Array.from(a.match(/../g),x=>parseInt(x,16));
}
const view=a=>new DataView(a.buffer,a.byteOffset,a.byteLength);
const H=(s,w)=>s.toString(16).toUpperCase().padStart(w,'0');
const findings=x=>'Findings: '+x.length+'.'+(x.length?'\n'+x.join('\n'):'');
const searchFields=a=>{const p=2**Math.floor(Math.log2(a));return [16*p,Math.log2(p),16*(a-p)];};
const sHdr='00 01 00 00 00 01 00 00 AA BB CC DD 5F 0F 3C F5 00 00 03 E8 '+'00 '.repeat(16)+'FF F6 FF 15 02 58 03 16 '+'00 '.repeat(6)+'00 01 00 00';
globalThis.KitPack=[
 {id:'sfnt-directory-search-field-review',title:'SFNT directory search field review',zh:'SFNT 目录二分搜索字段核对',
  desc:'Derive searchRange, entrySelector and rangeShift from numTables and compare values copied from one SFNT directory. Does not read table records.',zhDesc:'按 numTables 计算 SFNT 目录 searchRange、entrySelector 和 rangeShift，并与摘录值比对。不读取表记录。',evidence:[spec+'otff#table-directory'],
  fields:[f('count','numTables','13'),f('observed','Declared searchRange, entrySelector, rangeShift','128,3,64')],
  run({count,observed}){const a=n(count,'numTables',4095);if(!a)throw Error('numTables must be positive.');
   const b=String(observed??'').split(',').map((s,i)=>n(s,'Search field '+(i+1),65535));if(b.length!==3)throw Error('Enter exactly three declared integers, comma-separated.');
   const expected=searchFields(a),k=['searchRange','entrySelector','rangeShift'];return expected.map((x,i)=>k[i]+': expected '+x+', declared '+b[i]+' ('+(x===b[i]?'match':'difference')+').').join('\n');},
  expected:'searchRange: expected 128, declared 128 (match).\nentrySelector: expected 3, declared 3 (match).\nrangeShift: expected 80, declared 64 (difference).'},
 {id:'sfnt-table-directory-span-review',title:'SFNT table directory span and alignment review',zh:'SFNT 表目录区间对齐核对',
  desc:'Audit a standalone font’s extracted directory records for duplicate tags, 4-byte alignment, file bounds, occupied directory space and overlapping table data. Not for collections with shared tables.',zhDesc:'核对独立字体的目录记录：标签重复、四字节对齐、文件范围、目录占用和数据重叠。不能用于共享表的字体集合。',evidence:[spec+'otff#table-directory'],
  fields:[f('rows','JSON [tag, offset, unpadded length] records','[["head",60,54],["name",114,48],["cmap",164,20]]','area'),f('size','Font file byte length','183')],
  run({rows,size}){const a=arr(rows,'table records',x=>Array.isArray(x)&&x.length===3&&tag(x[0])&&uint(x[1],0xFFFFFFFF)&&uint(x[2],0xFFFFFFFF),4095),limit=n(size,'File length'),dir=12+16*a.length,out=[],used=new Set();
   if(!a.length||limit<12)throw Error('Supply a nonempty standalone font directory and file length of at least 12.');
   if(dir>limit)out.push('Directory alone exceeds file length.');
   for(const [t,o,l] of a){if(used.has(t))out.push(q(t)+' tag repeats.');used.add(t);
    if(o%4)out.push(q(t)+' start '+o+' is not 4-byte aligned.');
    if(l&&o<dir)out.push(q(t)+' starts inside the directory.');
    if(o+l>limit)out.push(q(t)+' ends beyond supplied file length.');
   }
   let high=-1,owner='';for(const [t,o,l] of [...a].sort((a,b)=>a[1]-b[1])){if(!l)continue;if(o<high)out.push(q(t)+' overlaps '+q(owner)+'.');if(o+l>high){high=o+l;owner=t;}}
   return 'Directory bytes through offset '+dir+' (exclusive).\n'+findings(out);},
  expected:'Directory bytes through offset 60 (exclusive).\nFindings: 2.\n"name" start 114 is not 4-byte aligned.\n"cmap" ends beyond supplied file length.'},
 {id:'sfnt-table-checksum-readback',title:'SFNT table checksum readback',zh:'SFNT 表校验和回读',
  desc:'Sum big-endian 32-bit words in copied table bytes with conceptual zero padding. For head only, zeros checkSumAdjustment while calculating its directory checksum.',zhDesc:'对摘录的表数据按大端 32 位字求和，尾部概念性补零。仅在 head 表目录校验和中将 checkSumAdjustment 置零。',evidence:[spec+'otff#calculating-checksums'],
  fields:[f('data','Complete unpadded table bytes as hex','01 02 03 04 05 06','area'),f('table','Four-character table tag','test'),f('expected','Directory checksum (8 hex digits)','06080304')],
  run({data,table,expected}){const a=hex(data),t=String(table??''),e=String(expected??'').trim();
   if(!tag(t)||!/^[0-9a-f]{8}$/i.test(e)||t==='head'&&a.length<54)throw Error('Supply a four-character tag, an 8-digit checksum, and all table bytes (head needs at least 54).');
   let sum=0;for(let i=0;i<a.length;i+=4){let word=0;for(let j=0;j<4;j++){const p=i+j;word=word*256+(t==='head'&&p>=8&&p<12?0:(a[p]??0));}sum=(sum+word)>>>0;}
   const r=H(sum,8);return 'Table '+q(t)+': calculated '+r+', directory '+e.toUpperCase()+'.\nMatches: '+(r===e.toUpperCase()?'yes':'no')+'.';},
  expected:'Table "test": calculated 06080304, directory 06080304.\nMatches: yes.'},
 {id:'opentype-head-core-field-readback',title:'OpenType head core field readback',zh:'OpenType head 核心字段回读',
  desc:'Read head magicNumber, unitsPerEm, and format selectors from the first 54 bytes. Distinguishes required field ranges from glyph-format assumptions; only checks these fields.',zhDesc:'从前 54 字节读取 head 魔数、unitsPerEm 和格式字段。只核对这些字段，不把常见字形格式偏好当作硬规则。',evidence:[spec+'head'],
  fields:[f('data','First 54 bytes of head (hex)',sHdr,'area')],
  run({data}){const a=hex(data);if(a.length!==54)throw Error('Paste exactly the first 54 bytes of head.');
   const d=view(a),m=d.getUint32(12),u=d.getUint16(18),i=d.getInt16(50),g=d.getInt16(52),out=[];
   const [xmin,ymin,xmax,ymax]=[36,38,40,42].map(offset=>d.getInt16(offset));
   if(xmin>xmax)out.push('Reversed head x bounds.');
   if(ymin>ymax)out.push('Reversed head y bounds.');
   if(m!==0x5F0F3CF5)out.push('Unexpected head magic.');
   if(u<16||u>16384)out.push('unitsPerEm outside 16–16384.');
   if(i!==0&&i!==1)out.push('indexToLocFormat is not 0 or 1.');
   if(g!==0)out.push('glyphDataFormat is not 0.');
   return 'Magic: '+H(m,8)+'. Units per em: '+u+'.\nindexToLocFormat: '+i+'. glyphDataFormat: '+g+'.\nFont bounds: x ['+xmin+', '+xmax+'], y ['+ymin+', '+ymax+'] (font units).\n'+findings(out);},
  expected:'Magic: 5F0F3CF5. Units per em: 1000.\nindexToLocFormat: 1. glyphDataFormat: 0.\nFont bounds: x [-10, 600], y [-235, 790] (font units).\nFindings: 0.'},
 {id:'opentype-loca-glyph-byte-span-review',title:'OpenType loca glyph byte span review',zh:'OpenType loca 字形数据字节区间核对',
  desc:'Calculate one glyf byte range from its two adjacent raw loca entries. Short entries are doubled; verifies ordered in-table positions and reports empty glyph data slots.',zhDesc:'以相邻两个原始 loca 项求一个 glyf 字节区间，短格式乘二，核对顺序和表范围，识别空字形槽。',evidence:[spec+'loca'],
  fields:[f('format','head.indexToLocFormat (0 or 1)','0'),f('lo','Raw loca entry for this glyph','100'),f('hi','Raw loca entry for next glyph','130'),f('size','glyf table length bytes','270')],
  run({format,lo,hi,size}){const d=n(format,'Format',1),max=d?0xFFFFFFFF:65535,m=d?1:2,a=n(lo,'First entry',max)*m,b=n(hi,'Second entry',max)*m,cap=n(size,'glyf length');
   if(b<a||b>cap)throw Error('loca offsets must be ordered and no greater than glyf length.');
   return 'glyf byte range: ['+a+', '+b+'). Length: '+(b-a)+'.'+(a===b?'\nThis glyph has no data in glyf.':'');},
  expected:'glyf byte range: [200, 260). Length: 60.'},
 {id:'opentype-hmtx-tail-metric-readback',title:'OpenType hmtx tail metric readback',zh:'OpenType hmtx 尾部字形度量读取',
  desc:'Decode one glyph’s advance width and signed left side bearing from a complete small hmtx table. Tail glyphs reuse the last long metric’s advance but have their own bearing.',zhDesc:'从完整小型 hmtx 表读取指定字形的宽度和有符号左侧边距；尾部字形继承最后一个长记录的宽度，但有独立边距。',evidence:[spec+'hmtx'],
  fields:[f('data','Complete hmtx table bytes as hex','01 F4 FF F6 02 58 00 04 FF FE 00 08','area'),f('long','hhea.numberOfHMetrics','2'),f('glyphs','maxp.numGlyphs','4'),f('gid','Glyph ID','2')],
  run({data,long,glyphs,gid}){const a=hex(data),h=n(long,'numberOfHMetrics',65535),g=n(glyphs,'numGlyphs',65535),i=n(gid,'Glyph ID',65535);
   if(!h||h>g||i>=g||a.length!==4*h+2*(g-h))throw Error('Glyph ID, long metric count and actual table length must agree with numGlyphs.');
   const d=view(a),adv=d.getUint16(4*Math.min(i,h-1)),lsb=d.getInt16(i<h?i*4+2:4*h+2*(i-h));
   return 'Glyph '+i+': advance width '+adv+'; left side bearing '+lsb+'.\nAdvance source glyph: '+Math.min(i,h-1)+'.';},
  expected:'Glyph 2: advance width 600; left side bearing -2.\nAdvance source glyph: 1.'},
 {id:'opentype-cmap-format12-glyph-lookup',title:'OpenType cmap format 12 glyph lookup',zh:'OpenType cmap 格式 12 字形映射查找',
  desc:'Look up one Unicode scalar from copied sorted format 12 groups with glyph bounds. The group maps sequential code points to sequential glyph IDs. Font fallback and shaping are out of scope.',zhDesc:'用已抄出的有序格式 12 分组映射单个 Unicode 标量，核对字形编号范围。不处理字体回退或整形。',evidence:[spec+'cmap#format-12-segmented-coverage'],
  fields:[f('groups','JSON [startCharCode, endCharCode, startGlyphID] groups','[[65,90,4],[128512,128514,80]]','area'),f('point','Unicode scalar in U+ notation','U+1F601'),f('glyphs','maxp.numGlyphs','100')],
  run({groups,point,glyphs}){const a=arr(groups,'format 12 groups',x=>Array.isArray(x)&&x.length===3&&x.every(v=>uint(v,0x10FFFF))),m=/^U\+([A-Fa-f0-9]{1,6})$/i.exec(String(point??'').trim()),g=n(glyphs,'numGlyphs',65535);
   if(!m||!g)throw Error('Use Unicode U+ notation and a positive glyph count.');const c=parseInt(m[1],16);
   if(c>0x10FFFF||c>=0xD800&&c<=0xDFFF)throw Error('Use a valid Unicode scalar.');
   let last=-1,result=null;for(const [x,y,z] of a){if(x>y||x<=last||z+y-x>=g)throw Error('Groups must be sorted, disjoint, non-reversed and inside the glyph count.');
    if(c>=x&&c<=y)result=z+c-x;last=y;}
   return 'U+'+H(c,4)+': '+(result===null?'not present in the supplied groups.':'glyph ID '+result+'.');},
  expected:'U+1F601: glyph ID 81.'},
 {id:'opentype-name-utf16be-record-readback',title:'OpenType UTF-16BE name record readback',zh:'OpenType UTF-16BE 名称记录回读',
  desc:'Decode one extracted Unicode name-record payload as strict big-endian UTF-16. Rejects incomplete units and isolated surrogates. Does not interpret legacy Macintosh encodings or choose a name record.',zhDesc:'用严格大端 UTF-16 解码已取出的 Unicode 名称记录，拒绝残缺单元与未配对代理。不解释旧 Macintosh 编码或选择名称记录。',evidence:[spec+'name'],
  fields:[f('data','Name record payload as hex','00 43 00 61 00 66 00 E9','area')],
  run({data}){const a=hex(data,8192);if(a.length%2)throw Error('UTF-16BE requires complete two-byte units.');let s;
   try{s=new TextDecoder('utf-16be',{fatal:true,ignoreBOM:true}).decode(a);}catch(_){throw Error('The name payload contains an invalid UTF-16BE sequence.');}
   return 'Bytes: '+a.length+'. UTF-16 units: '+s.length+'.\nName (JSON string): '+q(s);},
  expected:'Bytes: 8. UTF-16 units: 4.\nName (JSON string): "Café"'},
 {id:'opentype-style-flag-agreement-review',title:'OpenType Bold and Italic style flag agreement',zh:'OpenType 粗体斜体样式位一致性核对',
  desc:'Compare the Bold and Italic bits of OS/2 fsSelection and head macStyle and check the Regular bit’s exclusions. Does not infer style from names, STAT, or oblique geometry.',zhDesc:'对照 OS/2 fsSelection 与 head macStyle 的粗体、斜体位，检查 Regular 的互斥条件，不从命名、STAT 或倾斜角度推断样式。',evidence:[spec+'os2#fsselection',spec+'head'],
  fields:[f('selection','fsSelection as four hex digits','0061'),f('mac','macStyle as four hex digits','0001')],
  run({selection,mac}){const p=(s,name)=>{s=String(s??'').trim();if(!/^[0-9a-f]{4}$/i.test(s))throw Error(name+' needs four hex digits.');return parseInt(s,16);};
   const a=p(selection,'fsSelection'),b=p(mac,'macStyle'),out=[];
   const bold=!!(a&32),italic=!!(a&1),regular=!!(a&64);
   if(bold!==!!(b&1))out.push('Bold bits disagree.');
   if(italic!==!!(b&2))out.push('Italic bits disagree.');
   if(regular&&(bold||italic))out.push('fsSelection Regular cannot coexist with Bold or Italic.');
   return 'fsSelection Bold '+bold+', Italic '+italic+', Regular '+regular+'.\nmacStyle Bold '+!!(b&1)+', Italic '+!!(b&2)+'.\n'+findings(out);},
  expected:'fsSelection Bold true, Italic true, Regular true.\nmacStyle Bold true, Italic false.\nFindings: 2.\nItalic bits disagree.\nfsSelection Regular cannot coexist with Bold or Italic.'},
];
})();
