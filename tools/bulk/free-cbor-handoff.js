(() => {
'use strict';
const r='https://www.rfc-editor.org/rfc/rfc8949.html', seq='https://www.rfc-editor.org/rfc/rfc8742.html';
const f=(k,l,v,t='area')=>[k,l,v,t], q=JSON.stringify;
const hex=a=>Array.from(a,x=>x.toString(16).toUpperCase().padStart(2,'0')).join(' ');
const type=['unsigned integer','negative integer','byte string','text string','array','map','tag','simple/float'];
function bytes(raw){
 const s=String(raw??'').trim();if(!s||s.length>48000||!/^[A-Fa-f0-9\s]+$/.test(s))throw Error('Enter CBOR in hexadecimal, up to 16,000 bytes.');
 const h=s.replace(/\s/g,'');if(h.length%2||h.length>32000)throw Error('Use complete hex byte pairs.');
 return Uint8Array.from(h.match(/../g),v=>parseInt(v,16));
}
function err(i,msg){throw Error('Byte '+i+': '+msg+'.');}
function u8(b,i,o){
 try{return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(b.subarray(i,o));}catch(_){err(i,'invalid UTF-8 in text string');}
}
// Only rescan a failed chunk. Each emitted scalar completes a valid prefix.
function invalidStart(b,start,end){
 const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
 let next=start;
 for(let i=start;i<end;i++){
  try{if(decoder.decode(b.subarray(i,i+1),{stream:true}))next=i+1;}
  catch(_){return next;}
 }
 return next; // The original fatal decode rejected an incomplete suffix.
}
function item(b,i=0,d=0,chunk=0){
 if(d>=48)err(i,'nesting exceeds 48 levels');
 if(i>=b.length)err(i,'expected a complete CBOR item');
 const h=b[i],m=h>>>5,ai=h&31,ind=ai===31;let p=i+1,u=BigInt(ai),w=0;
 if(ai>=24&&ai<=27){
  w=2**(ai-24);if(p+w>b.length)err(p,'truncated argument');u=0n;for(const x of b.subarray(p,p+w))u=(u<<8n)|BigInt(x);p+=w;
 }else if(ai>=28&&ai<=30)err(i,'reserved additional information');
 if(ind&&![2,3,4,5].includes(m))err(i,'unexpected break or indefinite argument');
 const n={m,ai,u,w,i,start:p,end:p,parts:[]};
 const child=()=>{const x=item(b,p,d+1);p=x.end;return x;};
 if(m===2||m===3){
  if(ind){
   while(b[p]!==255){if(p>=b.length)err(p,'missing string break');const h=b[p];if(h>>>5!==m||(h&31)===31)err(p,'wrong or indefinite string chunk type');const part=item(b,p,d+1,n.parts.length+1);n.parts.push(part);p=part.end;}
   p++;
  }else{if(u>BigInt(b.length-p))err(p,'truncated string payload');p+=Number(u);if(m===3){
    try{n.text=u8(b,n.start,p);}
    catch(e){
     if(!chunk)throw e;
     err(invalidStart(b,n.start,p),'invalid UTF-8 in text string. Chunk '+chunk+' payload ['+n.start+', '+p+'). Each text chunk must contain complete UTF-8');
    }
   }}
 }else if(m===4||m===5){
  if(ind){
   while(b[p]!==255){if(p>=b.length)err(p,'missing container break');n.parts.push(child());if(m===5)n.parts.push(child());}p++;
  }else{
   const count=u*BigInt(m===5?2:1);if(count>BigInt(b.length-p))err(p,'truncated collection');
   for(let j=0;j<Number(count);j++)n.parts.push(child());
  }
 }else if(m===6)n.parts.push(child());
 else if(m===7&&ai===24&&u<32n)err(i,'invalid two-byte simple value');
 n.end=p;return n;
}
function exact(b,i=0){const x=item(b,i);if(x.end!==b.length)err(x.end,'extra bytes after one item');return x;}
function payload(b,n){
 if(n.ai!==31)return b.subarray(n.start,n.end);
 const length=n.parts.reduce((s,x)=>s+x.end-x.start,0),out=new Uint8Array(length);let p=0;
 for(const c of n.parts){const d=payload(b,c);out.set(d,p);p+=d.length;}return out;
}
function large(b,n){const a=payload(b,n);if(a.length>1024)throw Error('This exact bignum preview accepts up to 1,024 magnitude bytes.');let v=0n;for(const x of a)v=(v<<8n)|BigInt(x);return [v,a];}
function integer(n){return n.m===0?n.u:-1n-n.u;}
function shortest(u){return u<24n?0:u<=255n?1:u<=65535n?2:u<=4294967295n?4:8;}
function lex(a,b){for(let i=0;i<Math.min(a.length,b.length);i++)if(a[i]!==b[i])return a[i]-b[i];return a.length-b.length;}
function half(v){const s=(v&32768)?-1:1,e=(v>>10)&31,m=v&1023;return e===31?m?NaN:s*Infinity:e===0?s*m*2**-24:s*(1024+m)*2**(e-25);}
function float(b,n){const d=new DataView(b.buffer,b.byteOffset,b.byteLength);return n.w===2?half(Number(n.u)):n.w===4?d.getFloat32(n.start-4):d.getFloat64(n.start-8);}
function halfFits(x){
 if(!Number.isFinite(x)||x===0)return true;
 const a=Math.abs(x);if(a>65504)return false;
 return Number.isInteger(a*2**(a<2**-14?24:10-Math.floor(Math.log2(a))));
}
function tagged(b,key,kind){const n=exact(b);if(n.m!==6||!key.includes(n.u)||n.parts[0].m!==kind)throw Error('Unexpected tag or tagged item type.');return n;}
globalThis.KitPack=[
 {id:'cbor-integer-argument-width-readback',title:'CBOR integer argument width readback',zh:'CBOR 整数参数宽度核对',
  desc:'Read one untagged CBOR integer exactly, including negative values outside JavaScript’s safe number range. Compares argument width with the preferred shortest form.',zhDesc:'精确读取单个无标签 CBOR 整数（包括超出 JavaScript 安全数字范围的负数），比较参数宽度与最短形式。',evidence:[r+'#section-3.1',r+'#section-4.1'],
  fields:[f('data','One untagged integer in hex','39 00 18')],
  run({data}){const n=exact(bytes(data));if(n.m!==0&&n.m!==1)throw Error('Supply one CBOR integer of major type 0 or 1.');
   const width=shortest(n.u),head=n.m*32+(width?[1,2,4,8].indexOf(width)+24:Number(n.u));
   const preferred=[head];
   for(let i=width-1;i>=0;i--)preferred.push(Number((n.u>>BigInt(i*8))&255n));
   return 'Integer: '+integer(n)+'. Argument: '+n.u+'.\nArgument bytes: '+n.w+'. Preferred width: '+width+'.\nPreferred hex: '+hex(preferred)+'. Bytes saved: '+(n.w-width)+'.';},
  expected:'Integer: -25. Argument: 24.\nArgument bytes: 2. Preferred width: 1.\nPreferred hex: 38 18. Bytes saved: 1.'},
 {id:'cbor-definite-string-payload-readback',title:'CBOR definite string payload readback',zh:'CBOR 定长字符串载荷字节核对',
  desc:'Check one definite byte or text string and find the declared payload interval. Checks UTF-8 for text and shows only a short preview. Trailing data is not silently ignored.',zhDesc:'核对单个定长字节串或文本串，定位声明的载荷区间。文本检查 UTF-8 并仅展示短预览，不默默忽略尾随字节。',evidence:[r+'#section-3.1'],
  fields:[f('data','One definite byte or text string in hex','63 61 C3 A9')],
  run({data}){const b=bytes(data),n=exact(b);
   if(![2,3].includes(n.m)||n.ai===31)throw Error('Supply one definite-length byte or text string.');
   const preview=n.m===3?q([...n.text].slice(0,100).join('')):hex(payload(b,n).subarray(0,32))||'(empty)';
   return 'Kind: '+type[n.m]+'. Declared byte length: '+n.u+'.\nPayload: ['+n.start+', '+n.end+'). Preview: '+preview+(n.m===3&&[...n.text].length>100||n.m===2&&n.u>32n?' …':'')+'.';},
  expected:'Kind: text string. Declared byte length: 3.\nPayload: [1, 4). Preview: "aé".'},
 {id:'cbor-sequence-item-boundary-review',title:'CBOR sequence item boundary review',zh:'CBOR 序列顶层元素边界核对',
  desc:'Walk a concatenated CBOR sequence and list the end-exclusive byte ranges and top-level types. Reports malformed or truncated items but does not interpret tag semantics or reject duplicate map keys.',zhDesc:'遍历串接的 CBOR 序列，列出左闭右开的字节区间和顶层类型。报告结构或截断问题，不解释标签语义或判断映射键重复。',evidence:[seq+'#section-2',r+'#section-3'],
  fields:[f('data','One or more concatenated items in hex','01 82 02 03 61 41')],
  run({data}){const b=bytes(data),rows=[];let p=0,c=0;
   while(p<b.length){
    let n;
    try{n=item(b,p);}catch(cause){
     const e=new Error(cause.message+' Item '+(c+1)+' starts at byte '+p+'. Complete items: '+c+'. Unverified tail: ['+p+', '+b.length+') ('+(b.length-p)+' bytes).');
     e.tailOffset=p;throw e;
    }
    c++;if(rows.length<100)rows.push(c+': ['+p+', '+n.end+') '+type[n.m]+'.');p=n.end;}
   return 'Items: '+c+'. Bytes: '+b.length+'.\n'+rows.join('\n')+(c>rows.length?'\nOnly the first 100 ranges are shown.':'');},
  expected:'Items: 3. Bytes: 6.\n1: [0, 1) unsigned integer.\n2: [1, 4) array.\n3: [4, 6) text string.'},
 {id:'cbor-indefinite-string-chunk-readback',title:'CBOR indefinite string chunk readback',zh:'CBOR 不定长字符串分块核对',
  desc:'Inspect one indefinite string’s chunk boundaries, payload total, and break position. Each chunk must be definite and of the right type; each text chunk must be complete UTF-8.',zhDesc:'核对一个不定长字符串的分块、载荷总长和 break 位置。各块必须定长且类型一致，文本块须分别是完整 UTF-8。',evidence:[r+'#section-3.2.3'],
  fields:[f('data','One indefinite string in hex','7F 61 41 62 C3 A9 FF')],
  isFictionalRun({data}){return ['7F614162C3A9FF','7F62C3A9FF','5F41C341A9FF'].includes(String(data).replace(/\s/g,'').toUpperCase());},
  run({data}){const b=bytes(data),n=exact(b);if(![2,3].includes(n.m)||n.ai!==31)throw Error('Supply one indefinite-length byte or text string.');
   const a=payload(b,n),out=n.parts.slice(0,30).map((c,i)=>'Chunk '+(i+1)+': ['+c.start+', '+c.end+').');
   return n.parts.length+' '+type[n.m]+(n.parts.length===1?' chunk':' chunks')+'. Payload total: '+a.length+' bytes. Break at '+(n.end-1)+'.'+(out.length?'\n'+out.join('\n'):'')+(out.length<n.parts.length?'\nOnly the first 30 chunks are shown.':'');},
  expected:'2 text string chunks. Payload total: 3 bytes. Break at 6.\nChunk 1: [2, 3).\nChunk 2: [4, 6).'},
 {id:'cbor-deterministic-map-key-byte-order-review',title:'CBOR deterministic map key byte order review',zh:'CBOR 确定性映射键字节排序核对',
  desc:'Compare actual encoded keys in one definite map using RFC 8949 core lexicographic byte order. Does not check preferred widths or normalize encodings; this is not the legacy length-first order.',zhDesc:'按 RFC 8949 Core 的字节字典序核对一个定长映射的实际编码键；不检查键最短编码或规范化，也不采用旧的长度优先顺序。',evidence:[r+'#section-4.2.1'],
  fields:[f('data','One definite CBOR map in hex','A2 20 00 18 64 00')],
  run({data}){const b=bytes(data),n=exact(b);if(n.m!==5||n.ai===31)throw Error('Supply one definite CBOR map.');
   let bad=0,last;const out=[];for(let i=0;i<n.parts.length;i+=2){
    const k=n.parts[i],next=b.subarray(k.i,k.end);
    if(last&&lex(last,next)>=0){bad++;if(out.length<20)out.push('Key '+(i/2+1)+' at byte '+k.i+' does not strictly follow its predecessor.');}last=next;
   }
   return 'Keys: '+n.parts.length/2+'. Non-increasing neighbors: '+bad+'.'+(out.length?'\n'+out.join('\n'):'');},
  expected:'Keys: 2. Non-increasing neighbors: 1.\nKey 2 at byte 3 does not strictly follow its predecessor.'},
 {id:'cbor-map-simple-key-duplicate-review',title:'CBOR map simple key duplicate review',zh:'CBOR 映射简单键重复核对',
  desc:'Detect repeated integer, text, byte string or simple-value keys even when encoded differently. Float, tagged and compound keys are explicitly skipped; application-specific equivalence is out of scope.',zhDesc:'即使编码不同，也检测重复的整数、文本、字节串及简单值键。明确跳过浮点、标签和复合键，不判断应用自定义等价关系。',evidence:[r+'#section-5.6.1'],
  fields:[f('data','One CBOR map in hex','A3 01 F6 18 01 F5 61 31 F4')],
  run({data}){const b=bytes(data),n=exact(b);if(n.m!==5)throw Error('Supply one CBOR map.');
   const m=new Map(),out=[];let dup=0,skip=0;
   for(let i=0;i<n.parts.length;i+=2){
    const k=n.parts[i];let key;
    if(k.m===0||k.m===1)key='int/'+integer(k);
    else if(k.m===2||k.m===3)key=k.m+'/'+hex(payload(b,k));
    else if(k.m===7&&k.ai<25)key='simple/'+k.u;
    else{skip++;continue;}
    if(m.has(key)){dup++;if(out.length<20)out.push('Key at byte '+k.i+' duplicates key at byte '+m.get(key)+'.');}else m.set(key,k.i);
   }
   return 'Keys: '+n.parts.length/2+'. Duplicate simple keys: '+dup+'. Skipped: '+skip+'.'+(out.length?'\n'+out.join('\n'):'');},
  expected:'Keys: 3. Duplicate simple keys: 1. Skipped: 0.\nKey at byte 3 duplicates key at byte 1.'},
 {id:'cbor-float-shortest-lossless-width-review',title:'CBOR float shortest lossless width review',zh:'CBOR 浮点无损最短宽度核对',
  desc:'Compare one CBOR half, single or double float to the shortest representation of its numeric value. Preserves the sign of zero; NaN payload/sign preservation is outside this check.',zhDesc:'比较一个 CBOR 半精度、单精度或双精度浮点数与保持数值的最短形式，保留正负零区别，不核对 NaN 载荷和符号保留。',evidence:[r+'#section-4.1'],
  fields:[f('data','One binary16, binary32 or binary64 CBOR float','FA 3F C0 00 00')],
  run({data}){const b=bytes(data),n=exact(b);if(n.m!==7||n.ai<25)throw Error('Supply one CBOR floating-point item.');
   const x=float(b,n),w=halfFits(x)?2:Object.is(x,Math.fround(x))?4:8;
   return 'Value: '+(Object.is(x,-0)?'-0':String(x))+'.\nObserved: '+n.w*8+' bits. Shortest numeric width: '+w*8+' bits.'+(Number.isNaN(x)?'\nNaN payload and sign are not compared.':'');},
  expected:'Value: 1.5.\nObserved: 32 bits. Shortest numeric width: 16 bits.'},
 {id:'cbor-bignum-tag-value-readback',title:'CBOR bignum tags 2 and 3 value readback',zh:'CBOR 大整数标签 2/3 精确回读',
  desc:'Decode tag 2 and 3 byte magnitudes as exact signed integers. Flag leading zero bytes and tell whether the value can already fit an untagged major-type integer.',zhDesc:'精确解码 CBOR 标签 2/3 的字节幅值和符号，标记前导零，并说明是否可用无标签整数表示。',evidence:[r+'#section-3.4.3'],
  fields:[f('data','One tag 2 or 3 item in hex','C3 49 01 00 00 00 00 00 00 00 00')],
  run({data}){const b=bytes(data),n=tagged(b,[2n,3n],2),[x,a]=large(b,n.parts[0]),v=n.u===2n?x:-1n-x;
   return 'Tag '+n.u+'. Integer: '+v+'.\nLeading zero byte: '+(a[0]===0?'yes':'no')+'. Untagged integer fits: '+(x<=0xFFFFFFFFFFFFFFFFn?'yes':'no')+'.';},
  expected:'Tag 3. Integer: -18446744073709551617.\nLeading zero byte: no. Untagged integer fits: no.'},
 {id:'cbor-tag24-embedded-item-boundary-review',title:'CBOR tag 24 embedded item boundary review',zh:'CBOR 标签 24 内嵌数据项边界核对',
  desc:'Check that tag 24 contains a byte string holding exactly one structurally well-formed CBOR data item. Reports the embedded type and byte length, not tag semantics or duplicate keys.',zhDesc:'核对标签 24 的字节串中是否恰有一个结构完好的 CBOR 项，报告类型和字节长度，不判断嵌套标签语义或映射键重复。',evidence:[r+'#section-3.4.5.1'],
  fields:[f('data','One tag 24 with embedded CBOR in hex','D8 18 43 82 01 02')],
  run({data}){const b=bytes(data),n=tagged(b,[24n],2),a=payload(b,n.parts[0]),x=exact(a);
   return 'Embedded bytes: '+a.length+'. Exactly one item: yes.\nEmbedded type: '+type[x.m]+'.';},
  expected:'Embedded bytes: 3. Exactly one item: yes.\nEmbedded type: array.'},
 {id:'cbor-simple-value-marker-readback',title:'CBOR simple value marker readback',zh:'CBOR 简单值标记回读',
  desc:'Distinguish the wire markers for false, true, null, undefined, and other Simple codes without converting them to JSON defaults or accepting a float as a Simple code.',zhDesc:'区分 CBOR false、true、null、undefined 和其他简单值编码，不转换成 JSON 默认值，也不混同浮点数。',evidence:[r+'#section-3.3'],
  fields:[f('data','One CBOR simple value in hex','F7')],
  run({data}){const n=exact(bytes(data));if(n.m!==7||n.ai>=25)throw Error('Supply one simple value, not a float or container.');
   const names={20:'false',21:'true',22:'null',23:'undefined'};return 'Simple code: '+n.u+'.\nMeaning: '+(names[n.u]??'other simple value; consult the registry')+'.';},
  expected:'Simple code: 23.\nMeaning: undefined.'},
];
})();
