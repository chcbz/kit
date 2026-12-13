(() => {
'use strict';
const pq='https://parquet.apache.org/docs/file-format/';
const logical='https://github.com/apache/parquet-format/blob/master/LogicalTypes.md#';
const av='https://avro.apache.org/docs/1.12.0/specification/#';
const f=(key,label,value,type='text')=>[key,label,value,type];
const MAX=9223372036854775807n;
function integer(value,label,min=0n,max=MAX){
  const s=String(value??'').trim();
  if(!/^-?\d{1,19}$/.test(s)||BigInt(s)<min||BigInt(s)>max)throw Error(label+' must be an integer from '+min+' through '+max+'.');
  return BigInt(s);
}
function hex(raw,min,max,label){
  const s=String(raw??'');
  if(s.length>800)throw Error(label+' is too long.');
  const clean=s.trim().replace(/[ \r\n\t]/g,'').toLowerCase();
  if(!/^(?:[0-9a-f]{2})+$/.test(clean)||clean.length<min*2||clean.length>max*2)
    throw Error(label+' requires '+(min===max?min:min+'–'+max)+' hex byte(s).');
  return clean.match(/../g);
}
const little=arr=>BigInt('0x'+arr.slice().reverse().join(''));
const i64=(value,label)=>integer(value,label,-MAX-1n);
globalThis.KitPack=[
  {id:'parquet-plaintext-footer-offset-readback',title:'Parquet plaintext footer offset readback',zh:'Parquet 明文文件尾偏移核对',
   desc:'From file size and exactly eight plaintext footer bytes, read the metadata length and start offset for a PAR1 file. Does not parse Thrift, check leading magic, or open the file.',
   zhDesc:'输入文件总长和明文文件尾八字节，计算 PAR1 元数据的长度及起始偏移。不解析 Thrift、不检查文件头或读取文件。',
   evidence:[pq],
   fields:[f('size','Measured file length, bytes','1048576'),f('footer','Last eight bytes in hex','00 02 00 00 50 41 52 31')],
   run({size,footer}){
     const n=integer(size,'File length',13n),b=hex(footer,8,8,'Footer');
     if(b.slice(4).join('')!=='50415231')throw Error('Trailing magic is not PAR1. Encrypted-footer and other formats are not checked.');
     const count=little(b.slice(0,4)),offset=n-8n-count;
     if(!count||offset<4n)throw Error('Metadata length leaves no room for a valid plaintext layout.');
     return 'Footer metadata bytes: '+count+'.\nMetadata start offset: '+offset+' (zero-based).\nMetadata ends just before offset '+(n-8n)+'.';
   },expected:'Footer metadata bytes: 512.\nMetadata start offset: 1048056 (zero-based).\nMetadata ends just before offset 1048568.'},
  {id:'parquet-row-group-count-tieout',title:'Parquet row group count tie-out',zh:'Parquet 行组记录总量核对',
   desc:'Compare exported row-group num_rows values with the declared file-level num_rows. Paste one nonnegative integer per line. Does not decode files, count individual values, or inspect partitions.',
   zhDesc:'逐行填已导出的行组 num_rows，与文件元数据的 num_rows 核对。不解码文件、不数列值或查看分区。',
   evidence:['https://github.com/apache/parquet-format/blob/master/src/main/thrift/parquet.thrift'],
   quickDemos:{zeroGroups:{claimed:'0',groups:'[]'},oneEmptyGroup:{claimed:'0',groups:'0'}},
   isFictionalRun({claimed,groups}){
     return String(claimed).trim()==='0'&&['[]','0'].includes(String(groups).trim());
   },
   fields:[f('claimed','File metadata num_rows','200000'),f('groups','Row group counts (one per line, or [] for no groups)','65536\n65536\n65536\n3389','area')],
   run({claimed,groups}){
     const total=integer(claimed,'Declared count'),s=String(groups??'');
     if(s.length>50000)throw Error('Use at most 50,000 characters.');
     const values=s.trim();
     if(!values)throw Error('Paste the row group counts, or enter [] only if metadata confirms zero row groups.');
     const rows=values==='[]'?[]:values.split(/\r?\n/);
     if(rows.length>2000)throw Error('Review at most 2,000 row groups.');
     const sum=rows.reduce((v,x,i)=>v+integer(x,'Row group '+(i+1)),0n);
     return 'Row groups: '+rows.length+'.\nSum: '+sum+'.\nDeclared: '+total+'.\n'+
       (sum===total?'Counts agree.':'Group sum minus declared: '+(sum-total)+'.');
   },expected:'Row groups: 4.\nSum: 199997.\nDeclared: 200000.\nGroup sum minus declared: -3.'},
  {id:'parquet-fixed-decimal-precision-fit',title:'Parquet fixed-byte DECIMAL precision fit',zh:'Parquet 定宽 DECIMAL 精度核对',
   desc:'Check a FIXED_LEN_BYTE_ARRAY DECIMAL schema length, precision and scale. Reports maximum supported digits and the smallest fixed width that fits the requested precision. Schema preview only; not encoding or rounding values.',
   zhDesc:'核对 FIXED_LEN_BYTE_ARRAY 的 DECIMAL 字节宽度、precision 与 scale，输出能支持的最大精度和所需最小字节数。不编码或舍入实际值。',
   evidence:[logical+'decimal'],
   fields:[f('width','Fixed byte width (1–128)','8'),f('precision','Decimal precision','19'),f('scale','Decimal scale','2')],
   run({width,precision,scale}){
     const n=integer(width,'Width',1n,128n),p=integer(precision,'Precision',1n,300n),s=integer(scale,'Scale',0n,p);
     const max=w=>((1n<<(8n*w-1n))-1n).toString().length-1;
     const cap=max(n);
     let need=1n;
     while(max(need)<Number(p))need++;
     return 'Maximum precision at '+n+' bytes: '+cap+'.\nMinimum fixed width for precision '+p+': '+need+' bytes.\n'+
       (p<=BigInt(cap)?'The declaration fits with scale '+s+'.':'Precision exceeds the declared fixed width.');
   },expected:'Maximum precision at 8 bytes: 18.\nMinimum fixed width for precision 19: 9 bytes.\nPrecision exceeds the declared fixed width.'},
  {id:'parquet-utc-logical-timestamp-readback',title:'Parquet UTC logical timestamp readback',zh:'Parquet UTC 逻辑时间戳读回',
   desc:'Decode one signed TIMESTAMP integer explicitly marked isAdjustedToUTC=true, preserving millis, micros or nanos. Does not decode local timestamps or INT96, and never guesses a timezone.',
   zhDesc:'将明确 isAdjustedToUTC=true 的带符号整数读成 UTC 时刻，保留毫秒、微秒或纳秒。不处理本地时间戳、INT96 或猜测时区。',
   evidence:[logical+'timestamp'],
   fields:[f('value','Signed timestamp integer','-1'),f('unit','Unit (millis, micros or nanos)','nanos'),f('adjusted','isAdjustedToUTC (true only)','true')],
   run({value,unit,adjusted}){
     if(adjusted!=='true')throw Error('Only isAdjustedToUTC=true is supported; local timestamps are not UTC instants.');
     const n=i64(value,'Timestamp'),places={millis:3,micros:6,nanos:9};
     if(!Object.hasOwn(places,unit))throw Error('Unit must be millis, micros or nanos.');
     const digits=places[unit],d=10n**BigInt(digits),frac=(n%d+d)%d,ms=(n-frac)/d*1000n;
     const bound=8640000000000n*d;
     if(n< -bound||n>bound)throw Error('Timestamp is outside the browser calendar range.');
     const iso=new Date(Number(ms)).toISOString().replace(/\.000Z$/,'');
     return 'UTC timestamp: '+iso+'.'+String(frac).padStart(digits,'0')+'Z.\nInterpretation: signed '+unit+' since Unix epoch.';
   },expected:'UTC timestamp: 1969-12-31T23:59:59.999999999Z.\nInterpretation: signed nanos since Unix epoch.'},
  {id:'avro-single-object-fingerprint-readback',title:'Avro single-object header fingerprint readback',zh:'Avro 单对象头指纹读回',
   desc:'Decode the ten header bytes of one Avro single-object message: C3 01 marker plus a little-endian CRC-64-AVRO schema fingerprint. Reports the numeric fingerprint in hex. Does not calculate the fingerprint, fetch schemas, or decode the payload.',
   zhDesc:'离线解读 Avro 单对象消息的 C3 01 标记和八字节小端 CRC-64-AVRO schema 指纹，输出十六进制值。不计算指纹、获取 schema 或解析载荷。',
   evidence:[av+'single-object-encoding'],
   fields:[f('header','First exactly ten bytes of the message','C3 01 78 56 34 12 00 00 00 80')],
   run({header}){
     const b=hex(header,10,10,'Header');
     if(b[0]!=='c3'||b[1]!=='01')throw Error('Expected Avro single-object marker C3 01.');
     return 'Single-object marker: C3 01.\nSchema fingerprint: 0x'+little(b.slice(2)).toString(16).padStart(16,'0')+'.';
   },expected:'Single-object marker: C3 01.\nSchema fingerprint: 0x8000000012345678.'},
  {id:'avro-reader-added-field-default-review',title:'Avro added reader field default review',zh:'Avro 新增读端字段默认值核对',
   desc:'Review reader fields missing from writer field names. Reports whether each has an explicit default, including null. Applies to a matching top-level record without aliases. Does not check default types, nested schemas, removed fields or compatibility as a whole.',
   zhDesc:'比较同一顶层记录的写端字段名与读端字段，指出新增读端字段是否显式声明默认值（包括 null）。不处理别名、默认值类型、嵌套、已移除字段或整体兼容。',
   evidence:[av+'schema-resolution',av+'schema-record'],
   fields:[f('writer','Writer field names, one per line','id\namount','area'),
     f('reader','Reader schema JSON for the same record','{"type":"record","name":"Invoice","fields":[{"name":"id","type":"string"},{"name":"amount","type":"long"},{"name":"note","type":["null","string"],"default":null},{"name":"batch","type":"string"}]}','area')],
   run({writer,reader}){
     const name=/^[A-Za-z_][A-Za-z0-9_]*$/,raw=String(reader??''),old=String(writer??'').trim();
     if(raw.length>50000||old.length>30000)throw Error('Input is too long.');
     const names=old?old.split(/\r?\n/).map(x=>x.trim()):[];
     if(names.some(x=>!name.test(x))||new Set(names).size!==names.length)throw Error('Writer field names must be unique Avro names.');
     let def;
     try{def=JSON.parse(raw);}catch{throw Error('Reader schema must be valid JSON.');}
     if(def?.type!=='record'||!Array.isArray(def.fields)||def.fields.length>400||(def.aliases!==undefined))throw Error('Supply one top-level reader record with no aliases and up to 400 fields.');
     const used=new Set(),from=new Set(names),out=[];
     for(const field of def.fields){
       const key=field?.name;
       if(typeof key!=='string'||!name.test(key)||used.has(key)||field.aliases!==undefined||!Object.hasOwn(field,'type'))
         throw Error('Reader fields must have unique names and types, with no aliases.');
       used.add(key);
       if(!from.has(key))out.push(key+': '+(Object.hasOwn(field,'default')?'default present (type not checked).':'no default; missing writer field is an error.'));
     }
     return out.join('\n')||'No reader field is missing from the supplied writer names.';
   },offlineInvalid:{key:'reader',value:'{'},expected:'note: default present (type not checked).\nbatch: no default; missing writer field is an error.'},
  {id:'avro-zigzag-varint-readback',title:'Avro zigzag varint integer readback',zh:'Avro ZigZag 变长整数读回',
   desc:'Decode exactly one Avro int or long from hex bytes. Checks continuation, trailing bytes and signed width. Does not decode enclosing record data or infer the schema.',
   zhDesc:'从十六进制解码恰好一个 Avro int 或 long，检查续位、多余字节及有符号宽度。不解析整条记录或推断 schema。',
   evidence:[av+'primitive-types-1'],
   fields:[f('bytes','One zigzag varint in hex','d7 04'),f('kind','Schema type (int or long)','int')],
   run({bytes,kind}){
     if(kind!=='int'&&kind!=='long')throw Error('Type must be int or long.');
     const width=kind==='int'?32n:64n,b=hex(bytes,1,kind==='int'?5:10,'Varint');
     let u=0n;
     for(const [i,x] of b.entries()){
       const v=parseInt(x,16),last=i===b.length-1;
       if(last===Boolean(v&128))throw Error(last?'Missing varint terminator.':'Extra bytes after the terminator.');
       u|=BigInt(v&127)<<(BigInt(i)*7n);
     }
     if(u>=(1n<<width))throw Error('Encoded value exceeds the schema integer width.');
     return 'Decoded Avro '+kind+': '+((u>>1n)^-(u&1n))+'.\nEncoded bytes: '+b.length+'.';
   },expected:'Decoded Avro int: -300.\nEncoded bytes: 2.'},
  {id:'avro-ocf-block-sync-marker-review',title:'Avro object container block sync marker review',zh:'Avro OCF 分块同步标记核对',
   desc:'Compare the 16-byte header sync marker with the 16 bytes found at a candidate object-container block end. Reports differing byte positions. A match is not content validation or proof of a correct block boundary.',
   zhDesc:'对比 Avro 对象容器头的 16 字节同步标记与候选块尾字节，输出不一致位置。一致不等于验证内容或确定块边界。',
   evidence:[av+'object-container-files'],
   fields:[f('header','Header marker, exactly 16 hex bytes','00 11 22 33 44 55 66 77 88 99 aa bb cc dd ee ff'),
     f('block','Candidate block-end marker','00 11 22 33 44 55 66 77 88 99 aa bb cc dd ee 00')],
   run({header,block}){
     const a=hex(header,16,16,'Header marker'),b=hex(block,16,16,'Block marker'),out=[];
     a.forEach((x,i)=>{if(x!==b[i])out.push(i+1);});
     return out.length?'Marker mismatch at byte position(s): '+out.join(', ')+'.':'All 16 marker bytes match. Payload and block boundaries are not verified.';
   },expected:'Marker mismatch at byte position(s): 16.'}
];
})();
