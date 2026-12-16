(() => {
'use strict';
const y='https://yaml.org/spec/1.2.2/', t='https://toml.io/en/v1.0.0';
const f=(k,l,v,t='text')=>[k,l,v,t], q=JSON.stringify, str=x=>typeof x==='string';
const isolated=/[\uD800-\uDFFF]/u;
function raw(x,label,cap=50000){
 const s=String(x??'');if(!s.length||s.length>cap||isolated.test(s))throw Error('Enter '+label+' as complete Unicode text, up to '+cap+' UTF-16 units.');return s;
}
function json(x,label){try{return JSON.parse(raw(x,label));}catch(_){throw Error('Use valid JSON for '+label+'.');}}
function array(x,label,test){
 const a=json(x,label);if(!Array.isArray(a)||a.length>1000||!a.every(test))throw Error('Invalid '+label+' array (up to 1,000 entries).');return a;
}
const coreInt=/^(?:[+-]?\d+|0o[0-7]+|0x[0-9A-Fa-f]+)$/;
const coreFloat=/^(?:[+-]?(?:\.\d+|\d+(?:\.\d*)?)(?:[eE][+-]?\d+)?|[+-]?\.(?:inf|Inf|INF)|\.(?:nan|NaN|NAN))$/;
function core(s){
 if(/^(?:~|null|Null|NULL)?$/.test(s))return ['null','null'];
 if(/^(?:true|True|TRUE|false|False|FALSE)$/.test(s))return ['bool',s.toLowerCase()];
 if(coreInt.test(s))return ['int',BigInt(s).toString()];
 if(coreFloat.test(s))return ['float',s];
 return ['str',s];
}
function token(s){
 if(!str(s)||s.length>1000||s!==s.trim()||/[\x00-\x1F\x7F]/.test(s)||isolated.test(s))throw Error('Use a prepared unquoted single-line scalar without outer whitespace.');
 return s;
}
// A deliberately small block-mapping subset. Never skip unsupported entries.
function flatMapping(source){
 const rows=[];
 const atom=/^(?:[A-Za-z0-9_.+~-]+|"[^"\\\x00-\x1f\x7f-\x9f]*"|'[^'\x00-\x1f\x7f-\x9f]*')/;
 const lines=source.replace(/^\uFEFF/,'').split(/\r\n?|\n/);
 const note=lines[0]==='---';
 const stop=note?lines.indexOf('---',1):lines.length;
 if(stop<0)throw Error('Close the frontmatter with --- on its own line.');
 let listAllowed=false;
 for(let i=note?1:0;i<stop;i++){
  const line=lines[i];
  if(/^ *(?:#.*)?$/u.test(line))continue;
  if(listAllowed&&line.startsWith('  - ')){
   const item=line.slice(4).replace(/^ +/,'');
   const value=atom.exec(item)?.[0];
   if(!value||value==='-'||!/^(?: +(?:#.*)?)?$/u.test(item.slice(value.length)))
    throw Error('Line '+(i+1)+': use a simple scalar list item.');
   continue;
  }
  const invalid=()=>{throw Error('Line '+(i+1)+': use a flat YAML key: value pair or a JSON key inventory.');};
  const key=atom.exec(line)?.[0];
  if(!key||key.length>1000||['-','---','...'].includes(key))invalid();
  const rest=line.slice(key.length).replace(/^ +/,'');
  if(!/^:(?: |$)/.test(rest))invalid();
  const tail=rest.slice(1).replace(/^ +/,'');
  listAllowed=note&&(!tail||tail.startsWith('#'));
  if(tail&&!tail.startsWith('#')){
   const value=atom.exec(tail)?.[0];
   if(!value||value==='-'||!/^(?: +(?:#.*)?)?$/u.test(tail.slice(value.length)))invalid();
  }
  if(rows.length>=1000)throw Error('Use up to 1,000 entries.');
  const quoted=key[0]==='"'||key[0]==="'";
  rows.push([quoted?'string':'plain',quoted?key.slice(1,-1):key,i+1]);
 }
 return rows;
}
const escapeTable={b:'\b',t:'\t',n:'\n',f:'\f',r:'\r','"':'"','\\':'\\'};
const bareKey=/^[A-Za-z0-9_-]+$/;
function keyPath(x){return Array.isArray(x)&&x.length>0&&x.length<=20&&x.every(k=>str(k)&&k.length<=200&&!isolated.test(k));}
function rooted(x){return Array.isArray(x)&&x.length===2&&str(x[0])&&keyPath(x[1]);}
const issues=x=>'Findings: '+x.length+'.'+(x.length?'\n'+x.join('\n'):'');
const asciiAnchor=/^[A-Za-z0-9_.-]{1,80}$/;
function date(y,m,d){
 if(y<1||m<1||m>12||d<1)return false;
 const leap=y%4===0&&(y%100!==0||y%400===0);
 return d<=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][m-1];
}
function clock(h,m,s){return h<24&&m<60&&s<60;}
const inlineRisk='{\n  targets = [\n    "proof",\n    "web",\n  ],\n  label = "draft",\n}';
const inlineControl='{ targets = [\n  "proof",\n  "web",\n], label = "draft" }';
const inlineLabels={
 table_level_newline:'line break at the inline-table level',
 table_trailing_comma:'trailing comma before the closing brace'
};
const inlineBoundary='Checks two TOML 1.0 compatibility rules, not full TOML syntax or application compatibility.';
function inlineLayout(value){
 const s=raw(value,'one inline-table value').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
 if(/[\x00-\x08\x0B-\x1F\x7F]/.test(s))throw Error('Use LF or CRLF and no control characters.');
 const stack=[],hits=[];
 let i=0,line=1,tables=0,finished=false;
 const top=()=>stack.at(-1);
 const fail=()=>{throw Error('Line '+line+': expected one complete inline-table value with balanced delimiters and strings.');};
 const report=(pos,code)=>hits.push([pos.line,pos.offset,code]);
 function string(){
  const quote=s[i],multi=s.startsWith(quote.repeat(3),i);
  i+=multi?3:1;
  while(i<s.length){
   const ch=s[i++];
   if(ch==='\n'){if(!multi)fail();line++;continue;}
   if(ch==='\\'&&quote==='"'){
    if(i===s.length)fail();
    if(s[i++]==='\n'){if(!multi)fail();line++;}
    continue;
   }
   if(ch!==quote)continue;
   if(!multi)return;
   let n=1;while(s[i]===quote){n++;i++;}
   if(n>=3){if(n>5)fail();return;}
  }
  fail();
 }
 while(i<s.length){
  const ch=s[i],frame=top(),pos={line,offset:i};
  if(ch==='#'){while(i<s.length&&s[i]!=='\n')i++;continue;}
  if(ch==='\n'){
   if(frame?.kind==='{'&&!frame.newline){report(pos,'table_level_newline');frame.newline=true;}
   line++;i++;continue;
  }
  if(ch===' '||ch==='\t'){i++;continue;}
  if(finished||!frame&&ch!=='{')fail();
  if(ch==='{'||ch==='['){
   if(frame)frame.comma=null;
   if(stack.length>=48)throw Error('Use at most 48 nested tables or arrays.');
   if(ch==='{')tables++;
   stack.push({kind:ch,newline:false,comma:null});i++;continue;
  }
  if(ch==='}'||ch===']'){
   if(frame?.kind!==(ch==='}'?'{':'['))fail();
   if(ch==='}'&&frame.comma)report(frame.comma,'table_trailing_comma');
   stack.pop();i++;finished=!stack.length;continue;
  }
  frame.comma=ch===','?pos:null;
  if(ch==='"'||ch==="'")string();else i++;
 }
 if(!finished)fail();
 return {tables,hits:hits.sort((a,b)=>a[1]-b[1])};
}
function inlineReport({source}){
 const {tables,hits}=inlineLayout(source);
 return ['Inline tables: '+tables+'; TOML 1.0 layout blockers: '+hits.length+'.',
  ...hits.slice(0,80).map(([line,,code])=>'Line '+line+': '+inlineLabels[code]+'.'),
  ...(hits.length>80?['First 80 shown. Download all finding positions.']:[]),inlineBoundary].join('\n');
}
globalThis.KitPack=[
 {id:'yaml-core-plain-scalar-type-readback',title:'YAML 1.2 Core plain scalar type readback',zh:'YAML 1.2 Core 纯量类型回读',
  desc:'Show the Core schema tag inferred for a prepared plain scalar. Input is a JSON string to distinguish blank text from a missing field. Does not tokenize YAML or apply YAML 1.1 implicit types.',zhDesc:'展示 YAML 1.2 Core 对已提取未引号纯量推断的标签。输入用 JSON 字符串区分空值和空字段。不做 YAML 分词，不套用 YAML 1.1 隐式类型。',evidence:[y+'#103-core-schema'],
  fields:[f('data','Extracted plain scalar token as a JSON string','"on"')],
  run({data}){const s=token(json(data,'scalar token')),[kind,value]=core(s);
   return 'Core tag: !!'+kind+'.\n'+(kind==='float'?'Floating token: '+q(s)+' (not rounded).':'Resolved value: '+(kind==='str'?q(value):value)+'.');},
  expected:'Core tag: !!str.\nResolved value: "on".'},
 {id:'yaml-core-literal-scalar-key-collision',title:'YAML Core scalar key collision review',zh:'YAML Core 纯量键规范值冲突核对',
  desc:'Check a copied mapping’s simple scalar keys for equal canonical tag and value. Distinguishes plain keys from already decoded quoted strings. Floating and complex keys are deliberately excluded.',zhDesc:'对复制的同一映射简单纯量键按标签和值查冲突，区分普通键和已解码的带引号字符串。不处理浮点或复杂键。',evidence:[y+'#3213-node-comparison',y+'#103-core-schema'],
  quickDemos:{repeatedTags:{keys:'---\ntags:\n  - draft\nstatus: open\ntags:\n  - review\n---\ntags: not-a-property'},mergedTags:{keys:'---\ntags:\n  - draft\n  - review\nstatus: open\n---\ntags: not-a-property'}},
  isFictionalRun({keys}){return Object.values(this.quickDemos).some(x=>x.keys===keys);},
  fields:[f('keys','Simple Markdown frontmatter, flat YAML mapping or JSON [plain or string, key] pairs','[["plain","0xB"],["plain","11"],["string","11"],["plain","~"],["plain","null"]]','area')],
  run({keys}){const source=raw(keys,'a mapping'),flat=!/^\s*\[/.test(source);
   const a=flat?flatMapping(source):array(keys,'key inventory',x=>Array.isArray(x)&&x.length===2&&['plain','string'].includes(x[0])&&str(x[1])&&!isolated.test(x[1])),found=new Map();
   if(!a.length)throw Error('Supply at least one key.');
   a.forEach(([mode,k],i)=>{const [t,v]=mode==='plain'?core(token(k)):['str',k];if(t==='float')throw Error('Floating-point keys are outside this simple audit.');
    const id=q([t,v]);if(!found.has(id))found.set(id,{t,v,rows:[]});found.get(id).rows.push(flat?a[i][2]:i+1);
   });
   const collisions=[...found.values()].filter(x=>x.rows.length>1);
   return 'Key rows: '+a.length+'. Collision groups: '+collisions.length+'.'+collisions.map(({t,v,rows})=>'\n!!'+t+' '+q(v)+(flat?': lines ':': rows ')+rows.join(', ')+'.').join('');},
  expected:'Key rows: 5. Collision groups: 2.\n!!int "11": rows 1, 2.\n!!null "null": rows 4, 5.'},
 {id:'yaml-literal-block-tail-chomping-preview',title:'YAML literal block chomp preview',zh:'YAML 字面量块尾部换行策略预览',
  desc:'Compare strip, clip, and keep on the already dedented body of a literal YAML block. CRLF/CR become LF; this does not detect indentation or implement folded blocks.',zhDesc:'对已去缩进的 YAML 字面量块比较 strip、clip 和 keep；CRLF/CR 按 LF 处理。不推断缩进或处理 folded 块。',evidence:[y+'#8112-block-chomping-indicator'],
  fields:[f('body','Dedented body as a JSON string','"line\\r\\n\\r\\n\\r\\n"','area')],
  run({body}){const x=json(body,'dedented body');if(!str(x)||isolated.test(x))throw Error('Use one JSON string with complete Unicode.');
   const s=x.replace(/\r\n?/g,'\n'),strip=s.replace(/\n+$/,''),clip=strip&&s.endsWith('\n')?strip+'\n':strip;
   return 'Strip (|-): '+q(strip)+'\nClip (|): '+q(clip)+'\nKeep (|+): '+q(s);},
  expected:'Strip (|-): "line"\nClip (|): "line\\n"\nKeep (|+): "line\\n\\n\\n"'},
 {id:'yaml-anchor-alias-document-order-review',title:'YAML anchor and alias document order review',zh:'YAML 锚点与别名文档顺序核对',
  desc:'Review copied anchor, alias and document-boundary events. A reused anchor rebinds later aliases to the newest preceding anchor in the current document. Does not expand nodes or parse YAML.',zhDesc:'核对摘录的锚点、别名和文档分界事件。锚名重复时，后续别名绑定当前文档内最近的已声明锚点。不展开节点或解析 YAML。',evidence:[y+'#3222-anchors-and-aliases',y+'#71-alias-nodes'],
  fields:[f('events','JSON event tokens: &name, *name, or ---','["&base","*base","&base","*base","---","*base"]','area')],
  run({events}){const a=array(events,'events',x=>str(x)&&(x==='---'||(x[0]==='&'||x[0]==='*')&&asciiAnchor.test(x.slice(1)))),m=new Map(),out=[];let doc=1,unbound=0,rebind=0,links=0;
   if(!a.length)throw Error('Supply at least one event.');
   a.forEach((e,i)=>{if(e==='---'){if(i>0)doc++;m.clear();return;}const name=e.slice(1);
    if(e[0]==='&'){if(m.has(name))rebind++;m.set(name,i+1);}
    else if(m.has(name)){links++;out.push('Document '+doc+', alias event '+(i+1)+' → anchor event '+m.get(name)+'.');}
    else{unbound++;out.push('Document '+doc+', alias event '+(i+1)+' has no preceding anchor.');}
   });
   return 'Bound aliases: '+links+'. Unbound: '+unbound+'. Anchor rebindings: '+rebind+'.'+(out.length?'\n'+out.join('\n'):'');},
  expected:'Bound aliases: 2. Unbound: 1. Anchor rebindings: 1.\nDocument 1, alias event 2 → anchor event 1.\nDocument 1, alias event 4 → anchor event 3.\nDocument 2, alias event 6 has no preceding anchor.'},
 {id:'toml-inline-table-version-layout-review',title:'TOML 1.0 vs 1.1 inline table layout check',zh:'TOML 1.0／1.1 行内表换行与尾逗号检查',
  desc:'Check one extracted TOML inline-table value for table-level line breaks and trailing commas accepted in TOML 1.1 but rejected in TOML 1.0. Line breaks inside arrays or strings are not table-level breaks.',
  zhDesc:'核对摘录的一个 TOML 行内表值，查找 1.1 允许但 1.0 不允许的表级换行和尾逗号；不误报数组或字符串值内部的换行。',
  evidence:[t+'#inline-table','https://toml.io/en/v1.1.0#inline-table','https://github.com/kislyuk/yq/issues/221'],
  fields:[f('source','One TOML inline-table value, including outer braces',inlineRisk,'area')],
  quickDemos:{versionRisk:{source:inlineRisk},versionControl:{source:inlineControl}},layoutExamples:[inlineRisk,inlineControl],
  holdFailedFileInputs:true,failedFileLabels:{source:'inline-table value'},validateTextFile:inlineLayout,
  isFictionalRun({source}){return [inlineRisk,inlineControl].includes(String(source??'').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').trim());},
  run:inlineReport,
  reviewCsv({source}){return 'physical_line,issue\r\n'+inlineLayout(source).hits.map(([line,,code])=>line+','+code+'\r\n').join('');},
  expected:'Inline tables: 1; TOML 1.0 layout blockers: 2.\nLine 1: line break at the inline-table level.\nLine 6: trailing comma before the closing brace.\n'+inlineBoundary},
 {id:'toml-dotted-assignment-collision-review',title:'TOML dotted assignment collision review',zh:'TOML 点分赋值路径冲突核对',
  desc:'Check a copied sequence of dotted key assignments for exact redeclarations or key-vs-child conflicts. Input is already split into key components, not raw headers, inline tables or TOML source.',zhDesc:'核对已拆分键段的 TOML 点分赋值序列，检测重复赋值或值与下级路径冲突。不解析原始表头、行内表或 TOML 文件。',evidence:[t+'#keys'],
  fields:[f('keys','JSON array of already decoded key paths','[["db","host"],["db","port"],["db"],["db","host"],["db.host"]]','area')],
  quickDemos:{"parent": {"keys": "[[\"port\",\"name\"],[\"port\"],[\"port\",\"type\"]]"}, "value": {"keys": "[[\"port\"],[\"port\"],[\"port\",\"type\"]]"}},
   isFictionalRun(input){return Object.values(this.quickDemos).some(x=>Object.keys(x).every(k=>String(input[k]??'').trim()===x[k]));},
   run({keys}){const a=array(keys,'key paths',keyPath),root={children:new Map(),value:false},out=[];
   if(!a.length)throw Error('Supply at least one key assignment.');
   a.forEach((p,i)=>{let node=root;const r='Row '+(i+1)+' '+q(p)+': ';
    for(let j=0;j<p.length;j++){if(node.value){out.push(r+'an ancestor already holds a value.');return;}
     if(!node.children.has(p[j]))node.children.set(p[j],{children:new Map(),value:false});
     node=node.children.get(p[j]);
    }
    if(node.value)out.push(r+'already assigned.');else if(node.children.size)out.push(r+'would replace an existing dotted-key parent.');else node.value=true;
   });
   return issues(out);},
  expected:'Findings: 2.\nRow 3 ["db"]: would replace an existing dotted-key parent.\nRow 4 ["db","host"]: already assigned.'},
 {id:'toml-integer-token-base-and-range-review',title:'TOML integer token base and range review',zh:'TOML 整数字面量进制与范围核对',
  desc:'Read one TOML integer token in decimal, hex, octal or binary with legal underscore placement. Tests signed 64-bit portability without a JavaScript-number rounding step.',zhDesc:'读取 TOML 十进制、十六进制、八进制或二进制整数字面量并检查合法下划线位置，用精确整数核对有符号 64 位范围。',evidence:[t+'#integer'],
  fields:[f('literal','One TOML integer token','0x7FFF_FFFF_FFFF_FFFF')],
  run({literal}){const s=raw(literal,'integer token',300).trim();
   const base=/^[+-]?(?:0|[1-9](?:_?\d)*)$/.test(s)?10:/^0x[\da-fA-F](?:_?[\da-fA-F])*$/.test(s)?16:/^0o[0-7](?:_?[0-7])*$/.test(s)?8:/^0b[01](?:_?[01])*$/.test(s)?2:0;
   if(!base)throw Error('Not a supported TOML integer token: check prefix, sign and underscore placement.');
   const v=BigInt(s.replace(/_/g,'')),ok=v>=-(1n<<63n)&&v<(1n<<63n);
   return 'Base: '+base+'. Exact decimal: '+v+'.\nWithin signed 64-bit range: '+(ok?'yes':'no')+'.';},
  expected:'Base: 16. Exact decimal: 9223372036854775807.\nWithin signed 64-bit range: yes.'},
 {id:'toml-date-time-kind-readback',title:'TOML date and time literal kind readback',zh:'TOML 日期时间字面量类别核对',
  desc:'Classify a supported TOML date/time token without converting local time to UTC. Distinguishes local date, local time, local date-time and offset date-time. Leap seconds and year 0000 are outside this preview.',zhDesc:'区分 TOML 的本地日期、本地时间、本地日期时间和带偏移日期时间，不把本地值转成 UTC。不处理闰秒或 0000 年。',evidence:[t+'#offset-date-time',t+'#local-date-time',t+'#local-date',t+'#local-time'],
  fields:[f('literal','One unquoted TOML date/time token','1979-05-27 07:32:00.123456-07:00')],
  run({literal}){const s=raw(literal,'date/time token',200).trim(),d=/^(\d{4})-(\d{2})-(\d{2})$/;
   const a=d.exec(s);if(a){if(!date(+a[1],+a[2],+a[3]))throw Error('Invalid Gregorian calendar date.');return 'Type: local date. No time or offset.';}
   const c=/^(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?$/;
   const b=c.exec(s);if(b){if(!clock(+b[1],+b[2],+b[3]))throw Error('Invalid clock time in the supported range.');return 'Type: local time. Fractional digits: '+(b[4]?.length??0)+'. No date or offset.';}
   const m=/^(\d{4})-(\d{2})-(\d{2})[Tt ](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?([Zz]|[+-]\d{2}:\d{2})?$/.exec(s);
   if(!m||!date(+m[1],+m[2],+m[3])||!clock(+m[4],+m[5],+m[6]))throw Error('Not a supported TOML date/time token.');
   const z=m[8];if(z&&z.length>1&&(Number(z.slice(1,3))>23||Number(z.slice(4))>59))throw Error('UTC offset is out of range.');
   return 'Type: '+(z?'offset date-time':'local date-time')+'. Fractional digits: '+(m[7]?.length??0)+'. Offset: '+(z??'none')+'.';},
  expected:'Type: offset date-time. Fractional digits: 6. Offset: -07:00.'},
 {id:'toml-single-line-string-escape-readback',title:'TOML single-line string escape readback',zh:'TOML 单行字符串转义回读',
  desc:'Decode one quoted TOML basic or literal single-line string. Shows how a backslash differs between quote styles and verifies Unicode escapes. Does not process multiline syntax.',zhDesc:'解码一个 TOML 单行 basic 或 literal 字符串，对照两种引号中的反斜杠含义并核对 Unicode 转义。不处理多行语法。',evidence:[t+'#string'],
  fields:[f('literal','One single-line quoted TOML token','"Caf\\u00E9\\\\logs"')],
  quickDemos:{"literal": {"literal": "'part\\q'"}, "invalid": {"literal": "\"part\\q\""}, "escaped": {"literal": "\"part\\\\q\""}},
  isFictionalRun(input){return Object.values(this.quickDemos).some(d=>Object.entries(d).every(([k,v])=>input[k]===v));},
  run({literal}){const s=raw(literal,'quoted string',10000).trim(),d=s[0],body=s.slice(1,-1);
   if(s.length<2||!['"',"'"].includes(d)||s.at(-1)!==d||/[\x00-\x08\x0A-\x1F\x7F]/.test(body))throw Error('Use one complete TOML single-line quoted string.');
   let decoded='';
   if(d==="'"){if(body.includes("'"))throw Error('Literal single-line strings cannot contain single quotes.');decoded=body;}
   else for(let i=0;i<body.length;i++){const ch=body[i];if(ch==='"')throw Error('Escape a quote inside the basic string.');
    if(ch!=='\\'){decoded+=ch;continue;}const e=body[++i];
    if(Object.hasOwn(escapeTable,e))decoded+=escapeTable[e];
    else if(e==='u'||e==='U'){
     const width=e==='u'?4:8,h=body.slice(i+1,i+1+width),v=parseInt(h,16);
     if(h.length!==width||!/^[0-9A-Fa-f]+$/.test(h)||v>0x10FFFF||v>=0xD800&&v<=0xDFFF)throw Error('Unicode escape must be a complete scalar value.');
     decoded+=String.fromCodePoint(v);i+=width;
    }else throw Error('Unsupported or incomplete TOML basic-string escape.');
   }
   return 'String kind: '+(d==="'"?'literal':'basic')+'.\nDecoded (JSON string): '+q(decoded);},
  expected:'String kind: basic.\nDecoded (JSON string): "Café\\\\logs"'},
 {id:'toml-array-table-parent-occurrence-review',title:'TOML array-of-tables parent occurrence review',zh:'TOML 数组表子表归属核对',
  desc:'Trace child table headers under the most recent occurrence of one named root array of tables. Input is a prepared chronological header inventory for a single root, not an entire TOML grammar validator.',zhDesc:'追踪子表归属于指定根数组表中哪个最近出现的实例。输入该根对应的有序表头清单，不做完整 TOML 语法验证。',evidence:[t+'#array-of-tables'],
  fields:[f('root','One bare root array name','products'),f('headers','JSON [array or table, decoded path] headers','[["table",["products","details"]],["array",["products"]],["table",["products","details"]],["array",["products"]],["table",["products","shipping"]]]','area')],
  run({root,headers}){const r=raw(root,'root name',200).trim(),a=array(headers,'header inventory',x=>rooted(x)&&['array','table'].includes(x[0]));if(!bareKey.test(r))throw Error('Use a bare root table name.');
   let current=0,orphan=0;const out=[];a.forEach(([k,p],i)=>{
    if(p[0]!==r)throw Error('Supply headers only for the selected root.');
    if(k==='array'&&p.length===1){current++;return;}
    if(k!=='table'||p.length<2)throw Error('Use root array markers and descendant table headers only.');
    if(!current){orphan++;out.push('Header '+(i+1)+' has no preceding root occurrence.');}
    else out.push('Header '+(i+1)+' '+q(p)+' belongs to root occurrence '+current+'.');
   });
   return 'Root occurrences: '+current+'. Child headers without a preceding occurrence: '+orphan+'.'+(out.length?'\n'+out.join('\n'):'');},
  expected:'Root occurrences: 2. Child headers without a preceding occurrence: 1.\nHeader 1 has no preceding root occurrence.\nHeader 3 ["products","details"] belongs to root occurrence 1.\nHeader 5 ["products","shipping"] belongs to root occurrence 2.'},
];
})();
