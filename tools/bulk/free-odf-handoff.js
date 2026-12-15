(() => {
'use strict';
const base='https://docs.oasis-open.org/office/OpenDocument/v1.3/os/';
const pkg=base+'part2-packages/OpenDocument-v1.3-os-part2-packages.html';
const schema=base+'part3-schema/OpenDocument-v1.3-os-part3-schema.html';
const f=(k,l,v,t='text')=>[k,l,v,t], q=JSON.stringify;
const str=x=>typeof x==='string', obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const uint=(x,max)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
const show=a=>a.length?a.map(x=>q(x)).join(', '):'none';
function raw(x,label,cap=100000){
 const s=String(x??'');if(!s.length||s.length>cap)throw Error('Enter '+label+' (up to '+cap+' characters).');return s;
}
function json(x,label){
 try{return JSON.parse(raw(x,label));}catch(_){throw Error('Use valid JSON for '+label+'.');}
}
function array(x,label,test){
 const v=json(x,label);if(!Array.isArray(v)||v.length>2000||!v.every(test))throw Error('Invalid '+label+' array (up to 2,000 entries).');return v;
}
function int(x,label,min=0,max=1000000000){
 const s=String(x??'').trim(),n=Number(s);if(!/^-?\d+$/.test(s)||!Number.isSafeInteger(n)||n<min||n>max)throw Error(label+' must be an integer from '+min+' to '+max+'.');return n;
}
const fit=x=>uint(x,1000000000)&&x>0;
const path=x=>str(x)&&x.length>0&&x.length<=1000&&!/[\r\n\t\0]/.test(x);
const mime=x=>str(x)&&/^[A-Za-z0-9][A-Za-z0-9!#$&^_.+-]*\/[A-Za-z0-9][A-Za-z0-9!#$&^_.+-]*$/.test(x);
function zipBytes(x){
 const h=raw(x,'ZIP prefix hex',12000).replace(/\s/g,'');
 if(!/^(?:[A-Fa-f0-9]{2}){30,4000}$/.test(h))throw Error('Supply 30–4,000 complete hexadecimal bytes.');
 return Uint8Array.from(h.match(/../g),s=>parseInt(s,16));
}
function date(x){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(x)||x.startsWith('0000'))throw Error('Use a Gregorian YYYY-MM-DD date in years 0001–9999.');
 const ms=Date.parse(x+'T00:00:00Z');if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==x)throw Error('Invalid Gregorian date.');return ms;
}
const issues=x=>'Findings: '+x.length+'.'+(x.length?'\n'+x.join('\n'):'');
const ods='application/vnd.oasis.opendocument.spreadsheet';
const first='50 4B 03 04 14 00 00 00 00 00 00 00 00 00 00 00 00 00 2E 00 00 00 2E 00 00 00 08 00 00 00 6D 69 6D 65 74 79 70 65 '+[...ods].map(x=>x.charCodeAt(0).toString(16)).join(' ');
globalThis.KitPack=[
 {id:'odf-first-mimetype-zip-member-readback',title:'ODF first mimetype ZIP member readback',zh:'ODF 首个 ZIP 成员媒体类型核对',
  desc:'Read the opening ZIP local header and stored mimetype payload if present. Checks the first-member name, storage method, and absence of an extra field. Does not verify CRC or parse the package directory.',zhDesc:'读取开头 ZIP 本地头及未压缩 mimetype 数据，核对首成员名、存储方法和无扩展字段。不核对 CRC 或读取整个包目录。',evidence:[pkg+'#MIME_type_stream'],
  fields:[f('data','ZIP opening bytes in hex, including the first MIME payload',first,'area')],
  run({data}){const b=zipBytes(data),d=new DataView(b.buffer);if(d.getUint32(0,true)!==0x04034B50)throw Error('The prefix must start with a ZIP local file header.');
   const flags=d.getUint16(6,true),m=d.getUint16(8,true),z=d.getUint32(18,true),u=d.getUint32(22,true),l=d.getUint16(26,true),x=d.getUint16(28,true);
   if(30+l>b.length)throw Error('Include all filename bytes of the first ZIP member.');
   const name=String.fromCharCode(...b.slice(30,30+l)),out=[];
   if(name!=='mimetype')out.push('First ZIP filename is not mimetype.');
   if(m!==0)out.push('mimetype is not stored using ZIP method 0.');
   if(x!==0)out.push('First member has a nonempty local extra field.');
   let payload='not read.';
   if(name==='mimetype'&&!m&&!x){
    if(flags&9)out.push('Encrypted or data-descriptor headers are outside this local-size readback.');
    else if(!z||z!==u)out.push('Stored size fields do not give an equal nonempty payload.');
    else if(30+l+z>b.length)out.push('Paste more bytes to include the full MIME payload.');
    else{const t=String.fromCharCode(...b.slice(30+l,30+l+z));if(mime(t))payload=q(t)+'.';else out.push('Stored payload is not a bare ASCII media type.');}
   }
   return 'First ZIP member: '+q(name)+'. Payload: '+payload+'\n'+issues(out);},
  expected:'First ZIP member: "mimetype". Payload: "application/vnd.oasis.opendocument.spreadsheet".\nFindings: 0.'},
 {id:'odf-manifest-member-coverage-review',title:'ODF manifest file membership review',zh:'ODF 清单文件成员覆盖核对',
  desc:'Compare extracted ZIP member names with manifest full-path values. Applies ODF rules for normal files, optional META-INF entries, forbidden entries and missing packaged files. Directory markers are not ordinary files.',zhDesc:'把 ZIP 成员名和 manifest:full-path 清单对照，区分常规文件、可选 META-INF 项、禁止项和清单引用缺失。目录标记不当作普通文件。',evidence:[pkg+'#a_3_2_Manifest',pkg+'#a_4_3__manifest_file-entry_'],
  fields:[f('members','ZIP member names as JSON strings','["mimetype","content.xml","styles.xml","META-INF/manifest.xml","META-INF/extra.xml"]','area'),f('entries','Manifest full-path values as JSON strings','["/","content.xml","content.xml","ghost.xml"]','area')],
  run({members,entries}){const a=array(members,'ZIP members',path),b=array(entries,'manifest paths',path),files=new Set(a.filter(x=>!x.endsWith('/'))),seen=new Map(),out=[];
   if(!files.has('META-INF/manifest.xml'))out.push('Package does not contain META-INF/manifest.xml.');
   for(const x of b)seen.set(x,(seen.get(x)||0)+1);
   for(const x of files){if(x==='mimetype'||x.startsWith('META-INF/'))continue;const count=seen.get(x)||0;if(count!==1)out.push(q(x)+' has '+count+' manifest entries, expected 1.');}
   for(const x of seen.keys()){
    if(x==='mimetype'||x==='META-INF/manifest.xml')out.push(q(x)+' must not be listed in the manifest.');
    else if(!x.endsWith('/')&&!files.has(x))out.push(q(x)+' is listed but not in the package.');
   }
   return 'Packaged files: '+files.size+'. Manifest rows: '+b.length+'.\n'+issues(out);},
  expected:'Packaged files: 5. Manifest rows: 4.\nFindings: 3.\n"content.xml" has 2 manifest entries, expected 1.\n"styles.xml" has 0 manifest entries, expected 1.\n"ghost.xml" is listed but not in the package.'},
 {id:'odf-root-media-type-agreement-review',title:'ODF root and mimetype media type agreement',zh:'ODF 根清单与 mimetype 类型一致性',
  desc:'Compare a stored mimetype file value with the manifest root slash entry’s media type. Use JSON strings for exact byte-text comparisons, or null for absent data. Does not infer type from an extension.',zhDesc:'比较包中 mimetype 文件和值为 / 的清单根条目的媒体类型。用 JSON 字符串保留精确文本，null 表示缺失。不按扩展名推断。',evidence:[pkg+'#MIME_type_stream'],
  fields:[f('stored','mimetype content as JSON string or null',q(ods)),f('root','Root media type as JSON string or null','"application/vnd.oasis.opendocument.text"')],
  run({stored,root}){const a=json(stored,'mimetype'),b=json(root,'root media type'),out=[];
   if(!(a===null||str(a))||!(b===null||str(b)))throw Error('Use valid JSON strings or null.');
   if(a===null&&b!==null)out.push('The manifest root requires a mimetype member.');
   if(a!==null&&b===null)out.push('The mimetype member requires a manifest root entry with matching media type.');
   if(a!==null&&!mime(a))out.push('mimetype content is not a bare ASCII media type.');
   if(b!==null&&!mime(b))out.push('Root media type is not a bare ASCII media type.');
   if(a!==null&&b!==null&&a!==b)out.push('The two declared strings differ.');
   return 'mimetype: '+q(a)+'. Manifest root: '+q(b)+'.\n'+issues(out);},
  expected:'mimetype: "application/vnd.oasis.opendocument.spreadsheet". Manifest root: "application/vnd.oasis.opendocument.text".\nFindings: 1.\nThe two declared strings differ.'},
 {id:'odf-encrypted-entry-size-metadata-review',title:'ODF encrypted entry size metadata review',zh:'ODF 加密成员存储方法与尺寸元数据核对',
  desc:'Audit already observed ODF encryption metadata: original plaintext length in manifest:size and ciphertext length in the ZIP size fields for a stored encrypted member. Does not handle passwords, decrypt, or verify integrity.',zhDesc:'核对已观测的 ODF 加密元数据：manifest:size 记原明文长度，ZIP 存储成员尺寸记密文字节。没有口令、解密或完整性校验。',evidence:[pkg+'#a_3_4_Encryption',pkg+'#attribute-manifest_size'],
  fields:[f('entry','Extracted fields as JSON: method, manifestSize, zipStored, zipOriginal, ciphertext','{"method":8,"manifestSize":1250,"zipStored":560,"zipOriginal":1250,"ciphertext":560}','area')],
  quickDemos:{"stored": {"entry": "{\"method\":0,\"manifestSize\":900,\"zipStored\":40,\"zipOriginal\":40,\"ciphertext\":40}"}, "different": {"entry": "{\"method\":0,\"manifestSize\":901,\"zipStored\":40,\"zipOriginal\":40,\"ciphertext\":40}"}, "wrong": {"entry": "{\"method\":0,\"manifestSize\":900,\"zipStored\":40,\"zipOriginal\":900,\"ciphertext\":40}"}},
  isFictionalRun(input){return Object.values(this.quickDemos).some(d=>Object.entries(d).every(([k,v])=>input[k]===v));},
  run({entry}){const a=json(entry,'encrypted entry metadata'),z=x=>uint(x,Number.MAX_SAFE_INTEGER),out=[];
   if(!obj(a)||!uint(a.method,65535)||!z(a.zipStored)||!z(a.zipOriginal)||!z(a.ciphertext)||a.manifestSize!==null&&!z(a.manifestSize))throw Error('Provide method, ZIP size fields, observed ciphertext length, and a manifest size or null.');
   if(a.method!==0)out.push('Encrypted ZIP member must be marked STORED (method 0).');
   if(a.manifestSize===null)out.push('manifest:size must give the original uncompressed, unencrypted length.');
   if(a.zipStored!==a.ciphertext||a.zipOriginal!==a.ciphertext)out.push('ZIP size fields should both reflect the encrypted payload length.');
   return 'Manifest original size: '+(a.manifestSize??'absent')+'. Observed ciphertext length: '+a.ciphertext+'.\n'+issues(out);},
  expected:'Manifest original size: 1250. Observed ciphertext length: 560.\nFindings: 2.\nEncrypted ZIP member must be marked STORED (method 0).\nZIP size fields should both reflect the encrypted payload length.'},
 {id:'ods-repeated-row-position-readback',title:'ODS repeated row position readback',zh:'ODS 重复行展开位置回读',
  desc:'Map one logical spreadsheet row to its physical table-row element and one-based occurrence. For a copied flat row list, null repeat means the attribute was omitted and counts as one.',zhDesc:'把逻辑行号定位到物理 table-row 元素和本次重复序号。输入展平的行元素清单，null 表示省略属性，计一行。',evidence:[schema+'#attribute-table_number-rows-repeated'],
  fields:[f('rows','table-row repeat counts (null = omitted)','[1,3,null,2]'),f('target','One-based logical row','4')],
  run({rows,target}){const a=array(rows,'row repetition',x=>x===null||fit(x)),t=int(target,'Logical row',1,2000000000000);let total=0,loc=null;
   if(!a.length)throw Error('Supply a nonempty row inventory.');
   a.forEach((x,i)=>{const times=x??1;if(t>total&&t<=total+times)loc=[i+1,t-total,total+1,total+times];total+=times;});
   return 'Physical rows: '+a.length+'. Logical rows: '+total+'.\n'+(loc?'Logical row '+t+' is physical row '+loc[0]+', occurrence '+loc[1]+' (logical rows '+loc[2]+'–'+loc[3]+').':'Logical row '+t+' lies outside the supplied rows.');},
  expected:'Physical rows: 4. Logical rows: 7.\nLogical row 4 is physical row 2, occurrence 3 (logical rows 2–4).'},
 {id:'ods-column-run-width-tieout',title:'ODS column run width tie-out',zh:'ODS 重复列声明与行编码宽度对照',
  desc:'Compare declared table-column width with explicit cell slots encoded in one table-row. Counts repeated regular and covered cells, not merge span widths. Short explicit rows are reported, not automatically invalid.',zhDesc:'把重复的 table-column 声明与一行显式单元格槽位对照，常规与覆盖单元重复都展开；不把合并跨度当重复宽度。短行不自动判为无效。',evidence:[schema+'#attribute-table_number-columns-repeated',schema+'#element-table_covered-table-cell'],
  fields:[f('columns','table-column repeat counts (null = omitted)','[2,4,null]'),f('cells','[cell or covered, repeat or null] pairs','[["cell",2],["covered",1],["cell",3]]','area')],
  run({columns,cells}){const rep=x=>x===null||fit(x),d=array(columns,'column declaration repeats',rep),a=array(cells,'cell repeat rows',x=>Array.isArray(x)&&x.length===2&&['cell','covered'].includes(x[0])&&rep(x[1])),declared=d.reduce((u,v)=>u+(v??1),0);
   if(!d.length)throw Error('Supply at least one column declaration.');
   let total=0,covered=0;for(const [t,x] of a){total+=x??1;if(t==='covered')covered+=x??1;}
   return 'Declared logical columns: '+declared+'. Explicit cell slots: '+total+' ('+covered+' covered).\nExplicit minus declared: '+(total-declared)+'.';},
  expected:'Declared logical columns: 7. Explicit cell slots: 6 (1 covered).\nExplicit minus declared: -1.'},
 {id:'ods-merged-covered-cell-footprint-review',title:'ODS merged cell coverage footprint review',zh:'ODS 合并单元格覆盖槽位核对',
  desc:'Check expected covered-cell coordinates for one merged anchor. Supply already expanded one-based coordinates belonging to that merge. The anchor itself must not be supplied as a covered slot.',zhDesc:'核对一个合并锚点应有的 covered-table-cell 坐标。输入已展开且属于该合并的一基坐标，不应把锚点也标为覆盖。',evidence:[schema+'#attribute-table_number-columns-spanned',schema+'#element-table_covered-table-cell'],
  fields:[f('anchor','Anchor row,column','2,3'),f('shape','Rows,columns spanned','2,3'),f('slots','Copied covered [row,column] entries','[[2,4],[2,5],[3,3],[3,4],[4,3]]','area')],
  run({anchor,shape,slots}){const pair=x=>Array.isArray(x)&&x.length===2&&x.every(fit),nums=(s,l)=>{const a=String(s??'').split(',').map(x=>int(x,l,1));if(a.length!==2)throw Error('Use row,column pairs.');return a;};
   const [r,c]=nums(anchor,'anchor'),[h,w]=nums(shape,'shape'),a=array(slots,'covered coordinates',pair),cap=h*w;
   if(cap>100000)throw Error('Limit the merged footprint to 100,000 cells.');
   const seen=new Set(),inside=new Set(),outside=[],dup=[],missing=[];
   for(const [y,x] of a){const k=y+','+x;if(seen.has(k))dup.push(k);seen.add(k);
    if(y<r||y>=r+h||x<c||x>=c+w||y===r&&x===c)outside.push(k);else inside.add(k);
   }
   for(let y=r;y<r+h&&missing.length<15;y++)for(let x=c;x<c+w&&missing.length<15;x++)if(!(y===r&&x===c)&&!inside.has(y+','+x))missing.push(y+','+x);
   return 'Expected covered slots: '+(cap-1)+'. Missing: '+(cap-1-inside.size)+'.\nMissing preview: '+show(missing)+'.\nUnexpected: '+show(outside.slice(0,15))+'. Duplicates: '+show(dup.slice(0,15))+'.';},
  expected:'Expected covered slots: 5. Missing: 1.\nMissing preview: "3,5".\nUnexpected: "4,3". Duplicates: none.'},
 {id:'ods-cell-typed-value-attribute-review',title:'ODS typed cell value attribute review',zh:'ODS 单元格类型与存储值字段核对',
  desc:'Check the required office:* value attributes for one extracted typed cell. For strings, separately state whether the XML text differs from the stored value. Does not validate value syntax or recompute formulas.',zhDesc:'核对一个已摘录表格单元格的 office:* 值属性是否齐全。文本类型另指定 XML 文本是否与存储值不同。不验证字面值语法或执行公式。',evidence:[schema+'#attribute-office_value-type'],
  fields:[f('cell','JSON: type, valueAttrs (attribute names without office:), textDiffers','{"type":"currency","valueAttrs":["value"],"textDiffers":false}','area')],
  run({cell}){const a=json(cell,'cell record'),types={boolean:['boolean-value'],currency:['value','currency'],date:['date-value'],float:['value'],percentage:['value'],string:[],time:['time-value'],void:[]};
   if(!obj(a)||!Object.hasOwn(types,a.type)||!Array.isArray(a.valueAttrs)||!a.valueAttrs.every(x=>str(x)&&/^[a-z-]+$/.test(x))||typeof a.textDiffers!=='boolean')throw Error('Use a recognized value type, valueAttrs array and Boolean textDiffers.');
   const needed=a.type==='string'&&a.textDiffers?['string-value']:types[a.type],known=new Set(a.valueAttrs),missing=needed.filter(x=>!known.has(x)).map(x=>'office:'+x);
   return 'Type: '+a.type+'. Expected value attributes: '+show(needed.map(x=>'office:'+x))+'.\nMissing: '+show(missing)+'.';},
  expected:'Type: currency. Expected value attributes: "office:value", "office:currency".\nMissing: "office:currency".'},
 {id:'ods-matrix-result-export-boundary-review',title:'ODS matrix result export boundary review',zh:'ODS 矩阵公式结果导出范围核对',
  desc:'Compare a declared matrix result footprint with a planned rectangular export selection. Finds partial intersections that would split an array result. Does not evaluate the formula or inspect cached values.',zhDesc:'把声明的矩阵结果范围与计划导出矩形比较，报告局部相交而拆开数组结果的情况。不执行公式或读取缓存值。',evidence:[schema+'#attribute-table_number-matrix-columns-spanned',schema+'#attribute-table_number-matrix-rows-spanned'],
  fields:[f('matrix','JSON [anchor row, anchor col, row count, col count]','[2,3,3,2]'),f('selection','Inclusive JSON [first row, first col, last row, last col]','[1,1,3,4]')],
  run({matrix,selection}){const a=array(matrix,'matrix footprint',fit),b=array(selection,'selection',fit);
   if(a.length!==4||b.length!==4||b[0]>b[2]||b[1]>b[3]||a[2]*a[3]>Number.MAX_SAFE_INTEGER)throw Error('Provide two valid ordered four-integer inputs, with a safe total result area.');
   const [r,c,h,w]=a,[r0,c0,r1,c1]=b,endR=r+h-1,endC=c+w-1,H=Math.max(0,Math.min(endR,r1)-Math.max(r,r0)+1),W=Math.max(0,Math.min(endC,c1)-Math.max(c,c0)+1),n=H*W,t=h*w;
   return 'Matrix covers rows '+r+'–'+endR+', columns '+c+'–'+endC+'.\nSelected result cells: '+n+' of '+t+'. '+(n===0?'Disjoint.':n===t?'Complete result retained.':'Partial result: export would split the array.');},
  expected:'Matrix covers rows 2–4, columns 3–4.\nSelected result cells: 4 of 6. Partial result: export would split the array.'},
 {id:'ods-null-date-serial-origin-readback',title:'ODS custom null date and whole-day serial readback',zh:'ODS 自定义零日期与整日序号换算',
  desc:'Convert a whole-day serial against the document’s explicit table:null-date, with Gregorian leap-day rules. No Excel 1900 compatibility gap, fractional days or time zones are applied.',zhDesc:'按文档显式 table:null-date 换算整日序号并使用公历闰日。不会套用 Excel 1900 闰年兼容规则，也不处理小数天或时区。',evidence:[schema+'#element-table_null-date'],
  fields:[f('origin','Declared table:null-date (YYYY-MM-DD)','1899-12-30'),f('serial','Signed whole-day serial','60')],
  run({origin,serial}){const x=raw(origin,'null date',10),start=date(x),n=int(serial,'Day serial',-4000000,4000000),end=new Date(start+n*86400000).toISOString().split('T')[0];
   if(!/^\d{4}-\d\d-\d\d$/.test(end)||end.startsWith('0000'))throw Error('The result is outside years 0001–9999.');
   return 'Serial '+n+' from '+x+' → '+end+'.';},
  expected:'Serial 60 from 1899-12-30 → 1900-02-28.'},
];
})();
