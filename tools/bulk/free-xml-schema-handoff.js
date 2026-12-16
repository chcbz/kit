(() => {
'use strict';
const xml='https://www.w3.org/TR/xml/';
const ns='https://www.w3.org/TR/xml-names/';
const xsd='https://www.w3.org/TR/xmlschema11-1/';
const dt='https://www.w3.org/TR/xmlschema11-2/';
const spaceCases={
  nbspEdges:{data:'"\\u00a0A\\u00a0"',mode:'collapse'},
  plainEdges:{data:'" A "',mode:'collapse'}
};
function decimalReview({value,total,fraction}){
     const s=trim(value),m=/^[+-]?(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(s);
     if(!m||s.length>5000)throw Error('Use a plain decimal value without exponent (up to 5,000 characters).');
     const i=(m[1]||'').replace(/^0+/,'')||'0',q=(m[2]??m[3]??'').replace(/0+$/,''),scale=q.length;
     const digits=Math.max(scale,(i+q).replace(/^0+/,'').length,1);
     const p=trim(total)?uint(total,'totalDigits',5000n):null,fr=trim(fraction)?uint(fraction,'fractionDigits',5000n):null;
     if(p===null&&fr===null||p===0n)throw Error('Supply at least one facet; totalDigits must be positive.');
     const r=['Minimum totalDigits: '+digits+'; minimum fractionDigits: '+scale+'.'];
     if(p!==null&&fr!==null&&fr>p)r.push('Facet combination is invalid: fractionDigits exceeds totalDigits.');
     if(p!==null)r.push('totalDigits: '+(digits<=p?'fits.':'exceeded.'));
     if(fr!==null)r.push('fractionDigits: '+(scale<=fr?'fits.':'exceeded.'));
     const verdict=(n,limit)=>limit===null?'not_set':n<=limit?'fits':'exceeded';
     const combo=p!==null&&fr!==null&&fr>p?'invalid':'ok';
     const csv='minimum_total_digits,minimum_fraction_digits,total_limit,fraction_limit,facet_combination,total_result,fraction_result\r\n'+
       [digits,scale,p??'',fr??'',combo,verdict(digits,p),verdict(scale,fr)].join(',')+'\r\n';
     return {text:r.join('\n'),csv};
}
const quantities={integerTooLong:'1200.00',integerFits:'120.00',fractionFails:'12.50'};
const f=(key,label,value,type='text')=>[key,label,value,type];
const ws=/[ \t\r\n]+/;
const trim=s=>String(s??'').replace(/^[ \t\r\n]+|[ \t\r\n]+$/g,'');
function json(raw,label){
  try{return JSON.parse(String(raw??''));}catch(_){throw Error('Use valid JSON for '+label+'.');}
}
function string(raw){
  const s=json(raw,'character data');
  if(typeof s!=='string')throw Error('Enter one JSON string, including quotation marks.');
  return s;
}
function uint(raw,label,max=99999999999999999999n){
  const s=trim(raw);
  if(!/^\d{1,20}$/.test(s)||BigInt(s)>max)throw Error(label+' requires a decimal integer from 0 to '+max+'.');
  return BigInt(s);
}
const start='A-Z_a-z\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u02ff\u0370-\u037d\u037f-\u1fff\u200c-\u200d\u2070-\u218f\u2c00-\u2fef\u3001-\ud7ff\uf900-\ufdcf\ufdf0-\ufffd\\u{10000}-\\u{EFFFF}';
const ncname=new RegExp('^['+start+']['+start+'0-9.\\-\u00b7\u0300-\u036f\u203f-\u2040]*$','u');
const XML='http://www.w3.org/XML/1998/namespace', XMLNS='http://www.w3.org/2000/xmlns/';
function bindings(raw,allowLayers=false){
  const data=json(raw,'namespace bindings');
  const layered=Array.isArray(data), layers=layered?data:[data];
  if(layered&&!allowLayers)throw Error('Use a JSON object of in-scope prefix-to-URI bindings.');
  if(!layers.length||layers.length>32)throw Error('Supply 1 to 32 binding layers, from outermost to the selected element.');
  const b=new Map([['xml',XML]]);
  let count=0;
  for(const [i,o] of layers.entries()){
    const label=layered?'Layer '+(i+1)+': ':'';
    if(!o||Array.isArray(o)||typeof o!=='object')throw Error(label+'Use a JSON object of prefix-to-URI bindings.');
    const entries=Object.entries(o);
    count+=entries.length;
    if(count>300)throw Error('Supply up to 300 bindings across all layers.');
    for(const [k,v] of entries){
      if((k&&!ncname.test(k))||typeof v!=='string'||ws.test(v)||k==='xmlns'||v===XMLNS||
         (k==='xml')!==(v===XML)||(k!==''&&v===''))throw Error(label+'Invalid XML Namespaces 1.0 binding for '+JSON.stringify(k)+'.');
      b.set(k,v);
    }
  }
  return b;
}
function expand(raw,kind,b){
  const name=trim(raw),p=name.split(':');
  if(p.length>2||!p.every(x=>ncname.test(x)))throw Error('Invalid QName '+JSON.stringify(name)+'.');
  if(p[0]==='xmlns'&&p.length===2||kind==='attribute'&&name==='xmlns')throw Error('Do not include namespace declarations among names to resolve.');
  if(p.length===2&&!b.has(p[0]))throw Error('Prefix '+JSON.stringify(p[0])+' is not bound.');
  return {uri:p.length===2?b.get(p[0]):kind==='element'?b.get('')||'':'',local:p.at(-1)};
}
const show=({uri,local})=>uri?'{'+uri+'}'+local:'{}'+local;
const supplierBindings=JSON.stringify({'':'urn:inventory',m:'urn:supplier-meta'});
const supplierQName=(name,kind)=>({name,kind,bind:supplierBindings});
globalThis.KitPack=[
  {id:'xml-encoding-prefix-declaration-review',title:'XML encoding prefix and declaration review',zh:'XML 编码首字节与声明核对',
   desc:'Read a copied four-byte-or-longer XML prefix and compare recognizable signatures with an optional encoding declaration. Does not decode the full document, follow an HTTP header, or infer an encoding from all ASCII-compatible prefixes.',
   zhDesc:'从复制的文件首字节识别常见字节序标记，再对照可选的 encoding 声明。不解码全文、不读取 HTTP 头；相同 ASCII 前缀不能证明编码。',
   evidence:[xml+'#sec-guessing-no-ext-info',xml+'#charencoding'],
   fields:[f('hex','First 4–16 file bytes in hex','ff fe 3c 00 3f 00 78 00'),f('declared','Optional encoding label from the XML declaration','UTF-8')],
   run({hex,declared}){
     const h=String(hex??'').toLowerCase().replace(/[ \t\r\n]/g,'');
     if(!/^(?:[0-9a-f]{2}){4,16}$/.test(h))throw Error('Supply the first 4 to 16 bytes as paired hex.');
     const enc=trim(declared).toLowerCase();
     if(enc&&!/^[a-z][a-z0-9._-]{0,49}$/.test(enc))throw Error('Use an encoding label such as UTF-8 or UTF-16LE.');
     const b=h.slice(0,8),opts=new Map([
       ['0000feff',['UCS-4/UTF-32 big-endian BOM',['utf-32','utf-32be','iso-10646-ucs-4']]],
       ['fffe0000',['UCS-4/UTF-32 little-endian BOM',['utf-32','utf-32le','iso-10646-ucs-4']]],
       ['0000fffe',['Unusual UCS-4 BOM order 2143',null]],['feff0000',['Unusual UCS-4 BOM order 3412',null]],
       ['0000003c',['32-bit big-endian start pattern without BOM',null]],['3c000000',['32-bit little-endian start pattern without BOM',null]],
       ['00003c00',['32-bit 2143 start pattern without BOM',null]],['003c0000',['32-bit 3412 start pattern without BOM',null]],
       ['003c003f',['16-bit big-endian start pattern without BOM',null]],['3c003f00',['16-bit little-endian start pattern without BOM',null]],
       ['3c3f786d',['ASCII-compatible declaration prefix (not a unique encoding)',null]],['4c6fa794',['EBCDIC-family declaration prefix (not a unique code page)',null]]
     ]);
     const [kind,labels]=opts.get(b)||(
       h.startsWith('efbbbf')?['UTF-8 BOM',['utf-8']]:h.startsWith('fffe')?['UTF-16 little-endian BOM',['utf-16','utf-16le']]:
       h.startsWith('feff')?['UTF-16 big-endian BOM',['utf-16','utf-16be']]:['No listed signature in the supplied prefix',null]);
     const verdict=!enc?'No declaration supplied.':!labels?'Prefix alone does not verify declaration '+enc+'.':labels.includes(enc)?
       'Declaration '+enc+' is consistent with this signature.':'Declaration '+enc+' differs from the encoding indicated by this signature.';
     return 'Prefix finding: '+kind+'.\n'+verdict;
   },expected:'Prefix finding: UTF-16 little-endian BOM.\nDeclaration utf-8 differs from the encoding indicated by this signature.'},
  {id:'xml10-character-codepoint-review',title:'XML 1.0 character code-point review',zh:'XML 1.0 字符码位核对',
   desc:'Find decoded character data outside XML 1.0 Fifth Edition Char. Paste a JSON string to preserve controls as escapes. Does not validate markup, names, entities or escaping.',
   zhDesc:'检查已解码字符是否超出 XML 1.0 第五版的 Char 范围。JSON 字符串可用转义保留控制字符。不是标记、名称或实体校验。',
   evidence:[xml+'#charsets'],
   fields:[f('data','Character data as one JSON string','"OK\\u0001甲\\uFFFE"')],
   run({data}){
     const s=string(data),bad=[];let n=0;
     for(const ch of s){
       n++;
       const p=ch.codePointAt(0);
       if(!(p===9||p===10||p===13||p>=0x20&&p<=0xd7ff||p>=0xe000&&p<=0xfffd||p>=0x10000&&p<=0x10ffff))
         bad.push('Character '+n+': U+'+p.toString(16).toUpperCase().padStart(4,'0')+'.');
     }
     return 'Unicode positions checked: '+n+'. Disallowed by XML 1.0 Char: '+bad.length+'.'+(bad.length?'\n'+bad.join('\n'):'');
   },expected:'Unicode positions checked: 5. Disallowed by XML 1.0 Char: 2.\nCharacter 3: U+0001.\nCharacter 5: U+FFFE.'},
  {id:'xml10-external-line-ending-preview',title:'XML 1.0 external entity line ending preview',zh:'XML 1.0 外部文本换行规范化',
   desc:'Preview XML 1.0 line-end handling of literal decoded external text. CRLF and remaining CR become LF. This does not resolve character references or parse XML.',
   zhDesc:'预览 XML 1.0 对已解码外部文本字面行尾的处理：CRLF 和其余 CR 转为 LF。不展开字符引用、不解析 XML。',
   evidence:[xml+'#sec-line-ends'],
   fields:[f('data','Literal decoded text as a JSON string','"one\\r\\ntwo\\rthree\\nfour"')],
   run({data}){
     const s=string(data),pair=(s.match(/\r\n/g)||[]).length,cr=(s.match(/\r/g)||[]).length-pair,lf=(s.match(/\n/g)||[]).length-pair;
     return 'CRLF pairs: '+pair+'; standalone CR: '+cr+'; original standalone LF: '+lf+'.\nNormalized (JSON string): '+JSON.stringify(s.replace(/\r\n?/g,'\n'))+'.';
   },expected:'CRLF pairs: 1; standalone CR: 1; original standalone LF: 1.\nNormalized (JSON string): "one\\ntwo\\nthree\\nfour".'},
  {id:'xml-namespace-expanded-name-readback',title:'XML namespace expanded name readback',zh:'XML 命名空间展开名称核对',
   desc:'Resolve one XML Namespaces 1.0 element or attribute name using copied in-scope bindings or ordered ancestor layers. No URI is fetched.',
   zhDesc:'用作用域内的前缀表或按祖先顺序排列的声明，展开 XML 命名空间 1.0 元素名或属性名，不访问 URI。',
   evidence:[ns+'#defaulting',ns+'#ns-decl'],
   fields:[f('name','Element or attribute QName','sku'),f('kind','Use element or attribute','attribute'),f('bind','JSON bindings, with empty key for the default','{"":"urn:inventory","a":"urn:attributes"}')],
   qnameScopeSample:{name:'p:id',kind:'attribute',bind:JSON.stringify([{'':'urn:demo',p:'urn:metrics'},{'':'',p:'urn:child'}],null,2)},
   supplierQNameFixture:'<supplier xmlns="urn:inventory" xmlns:m="urn:supplier-meta"\n          sku="A-7" m:sku="B-2"><sku>A-7</sku></supplier>\n',
   quickDemos:{supplierPlain:supplierQName('sku','attribute'),supplierMeta:supplierQName('m:sku','attribute'),supplierElement:supplierQName('sku','element')},
   acceptsJsonArray:true,
   validateJsonFile(_key,value){bindings(value,true);},
   normalizeExample(key,value){if(key!=='bind')return value;try{return JSON.stringify(JSON.parse(value));}catch{return value;}},
   mixedExample({name,kind,bind}){
     if(trim(name)!=='sku'||trim(kind)!=='attribute')return false;
     try{return JSON.stringify(JSON.parse(bind))===JSON.stringify(JSON.parse(this.qnameScopeSample.bind));}
     catch{return false;}
   },
   isFictionalRun({name,kind,bind}){
     if(this.mixedExample({name,kind,bind}))return true;
     try{
       const data=JSON.parse(bind);
       if(['p:id','id','catalog'].includes(trim(name))&&JSON.stringify(data)===JSON.stringify(JSON.parse(this.qnameScopeSample.bind)))return true;
       const reference=JSON.parse(supplierBindings);
       return data&&Object.keys(data).length===2&&data['']===reference['']&&data.m===reference.m&&
         Object.values(this.quickDemos).some(d=>trim(name)===d.name&&trim(kind)===d.kind);
     }catch{return false;}
   },
   run({name,kind,bind}){
     const k=trim(kind);
     if(!['element','attribute'].includes(k))throw Error('Choose element or attribute.');
     const a=expand(name,k,bindings(bind,true));
     const hint=this.mixedExample({name,kind,bind})?'Mixed examples: sku is unprefixed. Enter p:id as an attribute to test the child scope in this sample.\n':'';
     return hint+'Expanded '+k+' name: '+show(a)+'.\n'+(a.uri?'Namespace URI is compared as an exact string.':'No namespace for this name.');
   },expected:'Expanded attribute name: {}sku.\nNo namespace for this name.'},
  {id:'xml-duplicate-expanded-attribute-review',title:'XML duplicate expanded attribute review',zh:'XML 等价属性名重复检查',
   desc:'Check the attribute names for one start tag after resolving their prefixes. Different prefixes bound to the same URI can still produce duplicate attribute names. Omit xmlns declarations and values.',
   zhDesc:'展开一个开始标签上的属性名前缀，找出 URI 与本地名都相同的重复属性。请勿填属性值或 xmlns 声明。',
   evidence:[ns+'#uniqAttrs',ns+'#defaulting'],
   fields:[f('names','JSON array of attribute QNames','["id","a:status","b:status","a:id"]'),f('bind','JSON of in-scope namespace bindings','{"":"urn:catalog","a":"urn:metadata","b":"urn:metadata"}')],
   quickDemos:{
     stockSame:{names:'["a:id","b:id"]',bind:'{"a":"urn:stock","b":"urn:stock"}'},
     stockCase:{names:'["a:id","b:id"]',bind:'{"a":"urn:stock","b":"urn:Stock"}'}
   },
   run({names,bind}){
     const a=json(names,'attribute names'),b=bindings(bind),seen=new Map(),dup=[],first=new Map(),hints=[];
     if(!Array.isArray(a)||!a.length||a.length>1500||!a.every(s=>typeof s==='string'))throw Error('Use a JSON array of 1 to 1,500 attribute names.');
     for(const [i,x] of a.entries()){
       const p=expand(x,'attribute',b),k=JSON.stringify([p.uri,p.local]);
       if(seen.has(k))dup.push('Attributes '+seen.get(k)+' and '+(i+1)+': '+show(p)+'.');
       else {
         seen.set(k,i+1);
         const group=JSON.stringify([p.uri.replace(/[A-Z]/g,c=>c.toLowerCase()),p.local]);
         if(first.has(group)){
           const prior=first.get(group);
           hints.push('Attributes '+prior.index+' and '+(i+1)+': distinct names; namespace URIs differ only in ASCII case ('+prior.uri+' vs '+p.uri+').');
         }else first.set(group,{index:i+1,uri:p.uri});
       }
     }
     return 'Attribute names: '+a.length+'. Duplicate occurrences: '+dup.length+'.'+(dup.length?'\n'+dup.join('\n'):'')+(hints.length?'\n'+hints.join('\n'):'');
   },expected:'Attribute names: 4. Duplicate occurrences: 1.\nAttributes 2 and 3: {urn:metadata}status.'},
  {id:'xsd-whitespace-facet-preview',title:'XSD whiteSpace facet preview',zh:'XSD whiteSpace 空白规范化预览',
   desc:'Compare preserve, replace and collapse for a datatype string using XML whitespace only. Tabs, LF and CR convert to spaces under replace; collapse also trims and coalesces spaces.',
   zhDesc:'预览 XSD 字符串上的 preserve、replace、collapse。只处理 XML 空白，保留不间断空格等其他字符。',
   evidence:[dt+'#dc-whiteSpace'],
   fields:[f('data','One JSON string with optional escapes','"  alpha\\t  beta\\r\\n gamma  "'),f('mode','preserve, replace, or collapse','collapse')],
   quickDemos:spaceCases,
   isFictionalRun({data,mode}){
     return trim(mode)==='collapse'&&Object.values(spaceCases).some(c=>JSON.parse(c.data)===string(data));
   },
   run({data,mode}){
     const s=string(data),m=trim(mode);
     if(!['preserve','replace','collapse'].includes(m))throw Error('Use preserve, replace or collapse.');
     const a=m==='preserve'?s:s.replace(/[\t\r\n]/g,' '),v=m==='collapse'?a.replace(/ +/g,' ').replace(/^ | $/g,''):a;
     return 'Facet: '+m+'.\nNormalized (JSON string): '+JSON.stringify(v)+'.\n'+(v===s?'Input did not change.':'Input changed.')+
       (v.includes('\u00a0')?'\nNon-breaking spaces (U+00A0) shown as escapes: '+JSON.stringify(v).replace(/\u00a0/g,'\\u00a0'):'');
   },expected:'Facet: collapse.\nNormalized (JSON string): "alpha beta gamma".\nInput changed.'},
  {id:'xsd-decimal-digit-facet-review',title:'XSD decimal totalDigits and fractionDigits review',zh:'XSD 小数 totalDigits 与 fractionDigits 核对',
   desc:'Check decimal value-space digit limits without binary rounding. Redundant fractional zeros are removed; leading fractional zeros still contribute to scale. Does not validate a whole schema or decimal pattern.',
   zhDesc:'按值空间而非显示格式检查小数精度。小数末尾多余零不计，小数前导零仍计入小数位数。不验证完整 Schema 或 pattern。',
   evidence:[dt+'#cvc-totalDigits-valid',dt+'#cvc-fractionDigits-valid'],
   fields:[f('value','Value in plain xs:decimal lexical form','-000.001200'),f('total','totalDigits (optional)','3'),f('fraction','fractionDigits (optional)','4')],
   quickDemos:Object.fromEntries(Object.entries(quantities).map(([key,value])=>[key,{value,total:'3',fraction:'0'}])),
   isFictionalRun({value,total,fraction}){return Object.values(quantities).includes(trim(value))&&trim(total)==='3'&&trim(fraction)==='0';},
   reviewCsv(input){return decimalReview(input).csv;},
   run(input){return decimalReview(input).text;
   },expected:'Minimum totalDigits: 4; minimum fractionDigits: 4.\nFacet combination is invalid: fractionDigits exceeds totalDigits.\ntotalDigits: exceeded.\nfractionDigits: fits.'},
  {id:'xsd-particle-occurrence-count-review',title:'XSD particle occurrence count review',zh:'XSD 元素粒子出现次数核对',
   desc:'Compare an observed count for one already matched particle with minOccurs and maxOccurs. Blank uses the schema defaults. Does not resolve choices, nested model groups or actual element matching.',
   zhDesc:'将已匹配的一个粒子的次数与 minOccurs/maxOccurs 比较，留空用默认值。不求解 choice、组嵌套或元素归属。',
   evidence:[xsd+'#cParticles'],
   fields:[f('min','minOccurs (default 1)','1'),f('max','maxOccurs, unbounded, or blank','3'),f('seen','Matched occurrences, one count per parent (up to 500)','4','area')],
   quickDemos:{unevenParents:{min:'1',max:'1',seen:'0\n2'},balancedParents:{min:'1',max:'1',seen:'1\n1'}},
   isFictionalRun({min,max,seen}){return min==='1'&&max==='1'&&['0\n2','1\n1'].includes(seen.replace(/\r\n?/g,'\n'));},
   run({min,max,seen}){
     const lo=uint(trim(min)||'1','minOccurs'),raw=trim(max)||'1',hi=raw==='unbounded'?null:uint(raw,'maxOccurs');
     if(hi!==null&&lo>hi)throw Error('minOccurs exceeds maxOccurs.');
     const lines=seen.replace(/\r\n?/g,'\n').replace(/\n$/,'').split('\n');
     if(lines.length>500)throw Error('Use at most 500 counts, one per line.');
     let below=0,above=0;
     const details=lines.map((line,i)=>{
       const n=uint(line,'Count on line '+(i+1));
       if(n<lo)below++;
       if(hi!==null&&n>hi)above++;
       return (lines.length>1?'Line '+(i+1)+': ':'')+'Observed: '+n+'. '+(n<lo?'Below the minimum by '+(lo-n)+'.':hi!==null&&n>hi?'Above the maximum by '+(n-hi)+'.':'Within bounds.');
     });
     const summary=lines.length>1?'Counts: '+lines.length+'; below: '+below+'; above: '+above+'; within: '+(lines.length-below-above)+'.\n':'';
     return 'Occurrence bound: '+lo+' through '+(hi===null?'unbounded':hi)+'.\n'+summary+details.join('\n');
   },offlineInvalid:{key:'min',value:'bad'},expected:'Occurrence bound: 1 through 3.\nObserved: 4. Above the maximum by 1.'},
  {id:'xsd-xsi-nil-nillable-review',title:'XSD xsi:nil and nillable review',zh:'XSD xsi:nil 与 nillable 声明核对',
   desc:'Check element nillability, xsi:nil lexical boolean, child content, and any fixed value for the nil rule. Character children include literal whitespace. Does not validate content for a non-nilled element.',
   zhDesc:'核对 nillable、xsi:nil 布尔值、字符或元素子内容及 fixed 限制；字面空白也是字符子内容。不验证未置空元素的其余内容规则。',
   evidence:[xsd+'#ed-nillable',xsd+'#cvc-elt'],
   fields:[f('nillable','Schema nillable: true or false','true'),f('nil','xsi:nil: absent, true, false, 1 or 0','1'),f('content','Observed character or element children: yes or no','yes'),f('fixed','Does the declaration have a fixed value? yes or no','no')],
   run({nillable,nil,content,fixed}){
     const a=trim(nillable),b=trim(nil),c=trim(content),d=trim(fixed);
     if(!['true','false'].includes(a)||!['absent','true','false','1','0'].includes(b)||![c,d].every(x=>['yes','no'].includes(x)))
       throw Error('Use the listed case-sensitive boolean or presence choices.');
     if(b==='absent')return 'xsi:nil is absent. No nil-specific finding.';
     if(a==='false')return 'Finding: xsi:nil is present on a declaration that is not nillable.';
     if(b==='false'||b==='0')return 'xsi:nil is false. The element is not nilled; ordinary content rules still apply.';
     const notes=[];
     if(c==='yes')notes.push('Finding: a nilled element cannot contain character or element children.');
     if(d==='yes')notes.push('Finding: a fixed declaration value conflicts with xsi:nil=true.');
     return notes.length?notes.join('\n'):'The supplied facts satisfy these nil-specific checks.';
   },expected:'Finding: a nilled element cannot contain character or element children.'},
  {id:'xsd-schema-location-pair-readback',title:'XSD xsi:schemaLocation pair readback',zh:'XSD xsi:schemaLocation 命名空间位置对',
   desc:'Split the copied xsi:schemaLocation value into namespace and location pairs. Keep URLs as plain hints and report duplicate namespace entries. Does not retrieve a schema or resolve relative URIs.',
   zhDesc:'按 XML 空白拆成命名空间和位置提示，报告重复的命名空间项。不获取 Schema，也不解析相对 URI。',
   evidence:[xsd+'#sec-sc-xsi.schemaLocation',xsd+'#schemaLocationHints'],
   fields:[f('hints','Copied xsi:schemaLocation attribute value','urn:item item-v3.xsd\nurn:price price.xsd\nurn:item backup.xsd','area')],
   run({hints}){
     const p=trim(hints).split(ws),seen=new Set(),out=[];
     if(!trim(hints)||p.length%2||p.length>1200)throw Error('Provide up to 600 complete namespace/location pairs.');
     for(let i=0;i<p.length;i+=2){
       out.push('Pair '+(i/2+1)+': '+JSON.stringify(p[i])+' → '+JSON.stringify(p[i+1])+(seen.has(p[i])?' (namespace repeats)':'')+'.');
       seen.add(p[i]);
     }
     return out.join('\n')+'\nLocations are hints; none were retrieved.';
   },expected:'Pair 1: "urn:item" → "item-v3.xsd".\nPair 2: "urn:price" → "price.xsd".\nPair 3: "urn:item" → "backup.xsd" (namespace repeats).\nLocations are hints; none were retrieved.'},
];
})();
