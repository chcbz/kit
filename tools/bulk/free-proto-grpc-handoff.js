(() => {
'use strict';
const proto='https://protobuf.dev/programming-guides/encoding/';
const guide='https://protobuf.dev/programming-guides/proto3/';
const wkt='https://protobuf.dev/reference/protobuf/google.protobuf/';
const rpc='https://github.com/grpc/grpc/blob/master/doc/PROTOCOL-HTTP2.md';
const rfc='https://www.rfc-editor.org/rfc/rfc4648.html';
const f=(k,l,v,t='text')=>[k,l,v,t], H=x=>x.toString(16).toUpperCase().padStart(2,'0');
const wire=['varint','fixed64','length-delimited','start group','end group','fixed32'];
const limit=536870911;
const fieldMaskPaths=value=>String(value??'').split(',').map(path=>path.trim());
const fieldMaskDemos={
 roundtrip:{paths:'display_name,billing_address.postal_code'},
 underscoreDigit:{paths:'route_2'},
 doubleUnderscore:{paths:'http__route'}
};
function s(x,label,cap=48000){const v=String(x??'').trim();if(!v||v.length>cap)throw Error('Enter '+label+' (up to '+cap+' characters).');return v;}
function bytes(x){
 const a=s(x,'hex bytes').replace(/\s/g,'');
 if(!/^(?:[0-9a-f]{2})+$/i.test(a)||a.length>32000)throw Error('Use complete hexadecimal bytes, up to 16,000.');return Uint8Array.from(a.match(/../g),n=>parseInt(n,16));
}
function err(p,msg){throw Error('Byte '+p+': '+msg+'.');}
function read(b,p){
 const start=p;let a=0n;
 for(let i=0;i<10;i++){
  if(p===b.length)err(p,'truncated varint');
  const x=b[p++];if(i===9&&x>1)err(p-1,'varint exceeds uint64');
  a|=BigInt(x&127)<<BigInt(i*7);
  if(x<128)return {a,p,n:p-start};
 }
 err(p,'varint exceeds 10 bytes');
}
function key(b,p){
 const {a,p:end,n}=read(b,p),w=Number(a&7n),field=Number(a>>3n);
 if(field<1||field>limit||w>5)err(p,'invalid field number or wire type');
 return {field,w,i:p,p:end,n};
}
function scope(b,p=0,group=0,depth=0){
 if(depth>=40)err(p,'group nesting exceeds 40 levels');
 const list=[];
 while(p<b.length){
  const k=key(b,p),start=k.p;p=start;
  if(k.w===4){if(group!==k.field)err(k.i,'unexpected or mismatched end group');return {list,p};}
  if(k.w===0)p=read(b,p).p;
  else if(k.w===1||k.w===5)p+=k.w===1?8:4;
  else if(k.w===2){const n=read(b,p);p=n.p;k.payload=p;if(n.a>BigInt(b.length-p))err(p,'truncated length-delimited payload');p+=Number(n.a);}
  else if(k.w===3)p=scope(b,p,k.field,depth+1).p;
  if(p>b.length)err(start,'truncated fixed-size payload');
  list.push({...k,end:p});
 }
 if(group)err(p,'missing end group');return {list,p};
}
function integer(x,label,lo,hi){
 const a=s(x,label,24);if(!/^[+-]?\d+$/.test(a))throw Error(label+' must be a base-10 integer.');
 const n=BigInt(a);if(n<lo||n>hi)throw Error(label+' is outside '+lo+' through '+hi+'.');return n;
}
function fract(n){if(!n)return '';const p=n.toString().padStart(9,'0');return '.'+(p.endsWith('000000')?p.slice(0,3):p.endsWith('000')?p.slice(0,6):p);}
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function base64(t){
 if(!/^[A-Za-z0-9+/]*={0,2}$/.test(t))throw Error('Use RFC 4648 Base64, not base64url.');
 const a=t.replace(/=+$/,''),n=a.length%4,p=t.length-a.length;
 if(n===1||p&&p!==(4-n)%4)throw Error('Incorrect Base64 length or padding.');
 const out=[];let v=0,bits=0;
 for(const c of a){v=v*64+alphabet.indexOf(c);bits+=6;if(bits>=8){bits-=8;const pow=2**bits;out.push(Math.floor(v/pow));v%=pow;}}
 if(v)throw Error('Nonzero unused Base64 tail bits.');return out;
}
globalThis.KitPack=[
 {id:'protobuf-wire-field-key-readback',title:'Protocol Buffers wire field key readback',zh:'Protobuf 字段键与 wire type 读取',
  desc:'Decode one encoded field key into its field number, wire type and header width. Flags field numbers reserved for the implementation in schema definitions, without rejecting a copied message for using them.',zhDesc:'将单个编码字段键解为编号、wire type 和头宽，提示定义时的保留字段号，不单凭该号拒绝已抄出的消息。',evidence:[proto,guide],
  fields:[f('data','One field key varint in hexadecimal','AA 01','area')],
  quickDemos:{lengthKey:{data:'AA 01'},varintKey:{data:'A8 01'}},
  isFictionalRun:({data})=>/^(AA|A8)01$/i.test(String(data).replace(/\s/g,'')),
  run({data}){const b=bytes(data),k=key(b,0);if(k.p!==b.length)err(k.p,'extra bytes after field key. Keep only the first '+k.p+' byte(s) or use the complete message reader');
   const parts=Array.from(b,(byte,i)=>i?(byte&127)+' × 128^'+i:String(byte&127));
   const tag=k.field*8+k.w;
   const math='\nTag: '+parts.join(' + ')+' = '+tag+'.\n'+tag+' = 8 × '+k.field+' + '+k.w+' (field × 8 + wire type).';
   return 'Field number: '+k.field+'. Wire type: '+k.w+' ('+wire[k.w]+').\nKey bytes: '+k.n+'.'+(k.field>=19000&&k.field<=19999?'\nThis number is reserved for schema implementations.':'')+math;},
  expected:'Field number: 21. Wire type: 2 (length-delimited).\nKey bytes: 2.\nTag: 42 + 1 × 128^1 = 170.\n170 = 8 × 21 + 2 (field × 8 + wire type).'},
 {id:'protobuf-wire-message-field-span-review',title:'Protobuf wire message field span review',zh:'Protobuf 消息顶层字段字节区间核对',
  desc:'Walk a copied binary message and list wire-level field intervals, including legacy groups. Length-delimited payload contents are not interpreted without a schema.',zhDesc:'遍历已拷贝消息的顶层字段区间，识别旧式 group。不在缺少模式时解释 length-delimited 载荷内容。',evidence:[proto],
  fields:[f('data','Complete protobuf wire message in hex','08 96 01 12 03 61 62 63','area')],
  quickDemos:{packedMessage:{data:'AA 01 05 01 00 02 AC 02'},emptyMessage:{data:'AA 01 00'}},
  isFictionalRun:({data})=>/^(AA01(05010002AC02|00)|0896011203616263)$/i.test(String(data).replace(/\s/g,'')),
  run({data}){const b=bytes(data),{list}=scope(b);
   function describe(x){
    const line='Field '+x.field+' ('+wire[x.w]+'): ['+x.i+', '+x.end+').';
    if(x.w!==2)return line;
    const size=x.end-x.payload;
    const preview=Array.from(b.subarray(x.payload,Math.min(x.end,x.payload+64)),H).join(' ');
    return line+'\nPayload ['+x.payload+', '+x.end+'), '+size+' byte'+(size===1?'':'s')+
     (size>64?' (first 64 only)':'')+': '+(preview||'(empty)');
   }
   return 'Top-level occurrences: '+list.length+'. Bytes: '+b.length+'.\n'+list.slice(0,60).map(describe).join('\n')+(list.length>60?'\nOnly the first 60 spans are shown.':'');},
  expected:'Top-level occurrences: 2. Bytes: 8.\nField 1 (varint): [0, 3).\nField 2 (length-delimited): [3, 8).\nPayload [5, 8), 3 bytes: 61 62 63'},
 {id:'protobuf-packed-scalar-payload-readback',title:'Protobuf packed scalar payload readback',zh:'Protobuf packed 标量序列回读',
  desc:'Decode one already extracted, nonempty packed payload as uint32, sint32, or little-endian fixed32. The field key and length must be removed first. Does not guess the schema.',zhDesc:'按 uint32、sint32 或小端 fixed32 读取一个已剥离字段键及长度的非空 packed 载荷。不推断模式。',evidence:[proto+'#packed'],
  fields:[f('data','Packed field payload only (hex)','01 00 02 AC 02','area'),f('kind','Element type: uint32, sint32, or fixed32','sint32')],
  run({data,kind}){const b=bytes(data),out=[];let n=0;
   if(!['uint32','sint32','fixed32'].includes(kind))throw Error('Select uint32, sint32 or fixed32.');
   if(kind==='fixed32'&&b.length%4)throw Error('A fixed32 payload needs a whole number of four-byte elements.');
   const d=new DataView(b.buffer);
   for(let p=0;p<b.length;){
    let a;if(kind==='fixed32'){a=BigInt(d.getUint32(p,true));p+=4;}
    else{const v=read(b,p);if(v.a>0xFFFFFFFFn)err(p,'element exceeds 32 wire bits');a=kind==='sint32'?(v.a>>1n)^(-(v.a&1n)):v.a;p=v.p;}
    n++;if(out.length<100)out.push(a.toString());
   }
   return 'Type: '+kind+'. Elements: '+n+'.\nValues: '+out.join(', ')+(n>out.length?', …':'')+'.';},
  expected:'Type: sint32. Elements: 4.\nValues: -1, 0, 1, 150.'},
 {id:'protobuf-oneof-wire-order-readback',title:'Protobuf oneof wire-order readback',zh:'Protobuf oneof 线序与最后成员核对',
  desc:'Trace which declared oneof field number occurs last in a copied wire message. Does not validate member wire types or decode and merge repeated message-valued members.',zhDesc:'找出一条已拷贝消息中最后出现的已声明 oneof 字段号。不核对成员 wire type，也不解码或合并消息型成员值。',evidence:[guide+'#oneof',proto+'#last-one-wins'],
  fields:[f('data','Complete protobuf wire message in hex','08 01 10 02 18 03 08 04','area'),f('fields','Comma-separated field numbers in this oneof','1,2')],
  run({data,fields}){const ids=new Set(s(fields,'oneof field numbers',400).split(',').map(x=>Number(integer(x,'Field number',1n,BigInt(limit))))),hits=scope(bytes(data)).list.filter(x=>ids.has(x.field));
   return 'Matching occurrences: '+hits.length+'.\nLast matched member: '+(hits.length?'field '+hits.at(-1).field+' at byte '+hits.at(-1).i:'none')+'.'+(hits.length?'\nWire member order: '+hits.slice(0,100).map(x=>x.field).join(', ')+(hits.length>100?', …':'')+'.':'');},
  expected:'Matching occurrences: 3.\nLast matched member: field 1 at byte 6.\nWire member order: 1, 2, 1.'},
 {id:'protobuf-timestamp-seconds-nanos-readback',title:'Protobuf Timestamp seconds and nanos readback',zh:'Protobuf Timestamp 秒和纳秒精确读取',
  desc:'Check Timestamp field ranges and preview canonical UTC JSON text with 0, 3, 6 or 9 decimal digits. Keeps nanoseconds exact and does not interpret local time.',zhDesc:'核对 Timestamp 秒和纳秒字段范围，预览 0、3、6 或 9 位小数的 UTC JSON 字符串。保持纳秒精度，不解释本地时间。',evidence:[wkt+'#timestamp'],
  fields:[f('seconds','Integer seconds since Unix epoch','-1'),f('nanos','Nonnegative integer nanoseconds','1001')],
  run({seconds,nanos}){const a=integer(seconds,'Timestamp seconds',-62135596800n,253402300799n),n=integer(nanos,'Timestamp nanos',0n,999999999n),t=new Date(Number(a)*1000).toISOString().slice(0,19);
   return 'UTC ProtoJSON timestamp: "'+t+fract(n)+'Z".';},
  expected:'UTC ProtoJSON timestamp: "1969-12-31T23:59:59.000001001Z".'},
 {id:'protobuf-duration-sign-protojson-review',title:'Protobuf Duration sign and ProtoJSON review',zh:'Protobuf Duration 符号与 JSON 表示核对',
  desc:'Validate signed Duration seconds and nanos, reporting sign mismatches rather than silently carrying or rounding. Shows the canonical relative-duration JSON string.',zhDesc:'核对 Duration 秒与有符号纳秒，报告符号不一致而不默默进位或四舍五入。展示规范相对时长 JSON 字符串。',evidence:[wkt+'#duration'],
  fields:[f('seconds','Signed seconds','0'),f('nanos','Signed nanoseconds','-250000000')],
  run({seconds,nanos}){const a=integer(seconds,'Duration seconds',-315576000000n,315576000000n),n=integer(nanos,'Duration nanos',-999999999n,999999999n);
   if(a>0n&&n<0n||a<0n&&n>0n)throw Error('Nonzero Duration seconds and nanos must have matching signs.');
   const abs=x=>x<0n?-x:x;
   return 'ProtoJSON duration: "'+(a<0n||n<0n?'-':'')+abs(a)+fract(abs(n))+'s".';},
  expected:'ProtoJSON duration: "-0.250s".'},
 {id:'protobuf-field-mask-json-path-preview',title:'Protobuf FieldMask JSON path preview',zh:'Protobuf FieldMask JSON 路径转换预览',
  desc:'Convert conventional lower_snake_case FieldMask paths to their comma-separated lowerCamelCase ProtoJSON string. Rejects underscore patterns that cannot round-trip under this spelling rule. Does not validate against a schema.',zhDesc:'将常规 lower_snake_case 的 FieldMask 路径转换为逗号连接的 lowerCamelCase ProtoJSON 字符串。拒绝不能按此规则往返的下划线写法，不核对具体模式。',evidence:[wkt+'#field-mask','https://protobuf.dev/programming-guides/json/'],
  fields:[f('paths','Comma-separated field paths in protobuf spelling','user.display_name,user.photo_url')],
  quickDemos:fieldMaskDemos,
  isFictionalRun({paths}){
   const normalized=fieldMaskPaths(paths).join(',');
   return normalized==='user.display_name,user.photo_url'||Object.values(fieldMaskDemos).some(demo=>demo.paths===normalized);
  },
  run({paths}){const a=fieldMaskPaths(s(paths,'field paths',5000)),seg=/^[a-z][a-z0-9]*(?:_[a-z][a-z0-9]*)*$/;
   if(a.length>300)throw Error('Enter at most 300 field paths.');
   for(const [i,p] of a.entries())for(const [j,k] of p.split('.').entries())
    if(!seg.test(k))throw Error('Path '+(i+1)+', segment '+(j+1)+': use a nonempty round-trippable lower_snake_case segment.');
   return 'Paths: '+a.length+'.\nProtoJSON string: '+JSON.stringify(a.map(x=>x.replace(/_([a-z])/g,(_,c)=>c.toUpperCase())).join(','));},
  expected:'Paths: 2.\nProtoJSON string: "user.displayName,user.photoUrl"'},
 {id:'grpc-message-length-prefix-boundary-review',title:'gRPC message length prefix boundary review',zh:'gRPC 五字节消息前缀与边界核对',
  desc:'Walk standard gRPC messages in assembled DATA bytes. Checks the five-byte prefix, compression flag and declared payload bounds, not HTTP/2 frames, gRPC-Web or decompression.',zhDesc:'遍历已拼合 DATA 字节中的标准 gRPC 消息，核对五字节前缀、压缩标志和载荷区间。不解析 HTTP/2 帧、gRPC-Web 或解压缩。',evidence:[rpc+'#requests',rpc+'#compressed-flag'],
  fields:[f('data','Concatenated message prefix and payload bytes (hex)','00 00 00 00 02 08 01 01 00 00 00 01 AA','area')],
  run({data}){const b=bytes(data),v=new DataView(b.buffer),out=[];let p=0,k=0;
   while(p<b.length){if(p+5>b.length)err(p,'truncated gRPC prefix');const f=b[p],n=v.getUint32(p+1),i=p+5,end=i+n;if(f>1)err(p,'invalid standard gRPC compression flag');if(end>b.length)err(i,'truncated declared payload');
    k++;if(out.length<60)out.push('Message '+k+': payload ['+i+', '+end+'), '+n+(n===1?' byte':' bytes')+', compressed flag '+f+'.');p=end;}
   return 'Messages: '+k+'. Total bytes: '+b.length+'.\n'+out.join('\n')+(k>out.length?'\nOnly the first 60 spans are shown.':'');},
  expected:'Messages: 2. Total bytes: 13.\nMessage 1: payload [5, 7), 2 bytes, compressed flag 0.\nMessage 2: payload [12, 13), 1 byte, compressed flag 1.'},
 {id:'grpc-binary-metadata-joined-value-readback',title:'gRPC joined binary metadata value readback',zh:'gRPC 二进制元数据拼接值回读',
  desc:'Split one comma-joined -bin header value before decoding padded or unpadded RFC 4648 Base64. Shows decoded lengths and up to 24 bytes per component; does not read HTTP headers or tokens.',zhDesc:'先拆逗号连接的 -bin 值，再分别解码 RFC 4648 带或不带填充的 Base64，展示长度和每项至多 24 字节。不读取实际 HTTP 头或令牌。',evidence:[rpc+'#requests',rfc+'#section-4'],
  fields:[f('data','Example -bin value only; do not enter secrets','CAE=,AQI','area')],
  run({data}){const a=s(data,'binary metadata value',12000).split(',').map(x=>x.trim());if(a.length>50)throw Error('Use at most 50 metadata components.');
   return 'Components: '+a.length+'.\n'+a.map((x,i)=>{const b=base64(x);return (i+1)+': '+b.length+' bytes; hex '+(b.slice(0,24).map(H).join(' ')||'(empty)')+(b.length>24?' …':'')+'.';}).join('\n');},
  expected:'Components: 2.\n1: 2 bytes; hex 08 01.\n2: 2 bytes; hex 01 02.'},
 {id:'grpc-timeout-header-unit-readback',title:'gRPC timeout header unit readback',zh:'gRPC 超时头单位与时间换算',
  desc:'Read a grpc-timeout token and convert it to exact nanoseconds and seconds. Enforces the positive eight-digit grammar and distinguishes M (minutes) from m (milliseconds).',zhDesc:'读取 grpc-timeout 值并精确换算纳秒和秒，要求最多八位正整数，区分 M（分钟）和 m（毫秒）。',evidence:[rpc+'#requests'],
  fields:[f('value','One grpc-timeout value','1500m')],
  run({value}){const a=/^(\d{1,8})([HMSmun])$/.exec(s(value,'timeout token',10)),m={H:3600000000000n,M:60000000000n,S:1000000000n,m:1000000n,u:1000n,n:1n};
   if(!a||BigInt(a[1])===0n)throw Error('Use a positive integer (at most 8 digits) and one case-sensitive unit: H, M, S, m, u, n.');
   const n=BigInt(a[1])*m[a[2]],floor=n/1000000000n,f=(n%1000000000n).toString().padStart(9,'0').replace(/0+$/,'');
   return 'Nanoseconds: '+n+'. Seconds: '+floor+(f?'.'+f:'')+'.';},
  expected:'Nanoseconds: 1500000000. Seconds: 1.5.'},
];
})();
