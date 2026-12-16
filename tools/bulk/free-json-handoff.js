(() => {
'use strict';
const rfc=(n,section)=>'https://www.rfc-editor.org/rfc/rfc'+n+'.html#section-'+section;
const f=(key,label,value,type='text')=>[key,label,value,type];
const tupleGuide='https://json-schema.org/draft/2020-12/release-notes#changes-to-items-and-additionalitems';
const encodeToken=s=>s.replace(/~/g,'~0').replace(/\//g,'~1');
const cleanDuplicateExample='{"rows":[{"id":2},{"id":3}]}';
const pointerDemo='{"orders":[{"id":9007199254740993,"sku/code":{"~raw":"demo"}}]}';
const localeDotDemo='{"checkout":{"title":"Nested label"},"checkout.title":"Literal label","save":"Save"}';
const reportPathDemo='{"product":{"code":"nested-001"},"product.code":"literal-002"}';
const reportPathReversed='{"product.code":"literal-002","product":{"code":"nested-001"}}';
// Preserve source slices and number lexemes; a JS Number must never change a customer identifier.
function parse(raw,label,nfc,locateFirst=false){
  const s=String(raw??'');
  if(!s||s.length>50000)throw Error(label+' requires JSON of up to 50,000 characters.');
  const dup=[],str=/"(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y,
    atom=/(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/y;
  let i=0;
  function space(){while(i<s.length&&/[ \r\n\t]/.test(s[i]))i++;}
  function fail(){throw Error(label+' has invalid JSON at character '+(i+1)+'.');}
  function token(re){re.lastIndex=i;const m=re.exec(s);if(!m)fail();i=re.lastIndex;return m[0];}
  function node(path,depth){
    if(depth>70)throw Error(label+' exceeds the preview nesting limit (70).');
    space();
    const start=i,c=s[i];
    if(c==='{'||c==='['){
      i++;space();
      const obj=c==='{',end=obj?'}':']',members=obj?new Map():[];
      const normalized=nfc&&obj?new Map():null;
      // Paths may repeat under duplicate parents. Match only inside this object.
      const first=locateFirst&&obj?new Map():null;
      if(s[i]!==end)while(true){
        if(obj){
          const at=i,key=JSON.parse(token(str)),keyEnd=i,p=path+'/'+encodeToken(key);
          // Only compare distinct decoded names inside this particular object.
          if(normalized&&!members.has(key)){
            const name=key.normalize('NFC');
            if(normalized.has(name))nfc.push({first:normalized.get(name),start:at,end:keyEnd});
            else normalized.set(name,at);
          }
          space();if(s[i++]!==':')fail();
          const val=node(p,depth+1);
          if(members.has(key))dup.push([p,at+1,keyEnd,first?.get(key)]);
          else{
            members.set(key,val);
            if(first)first.set(key,[at,keyEnd]);
          }
        }else members.push(node(path+'/'+members.length,depth+1));
        space();
        if(s[i]===end)break;
        if(s[i++]!==',')fail();
        space();
      }
      i++;
      return {kind:obj?'object':'array',members,start,end:i};
    }
    const literal=c==='"'?token(str):token(atom);
    return {kind:'scalar',literal,start,end:i};
  }
  const value=node('',0);
  space();if(i!==s.length)fail();
  return {s,value,dup};
}
function unique(doc,label){
  if(doc.dup.length)throw Error(label+' repeats a member name. Resolve duplicates before processing.');
  return doc.value;
}
function localeDotReview(raw){
 const source=String(raw??''),bom=source.startsWith('\uFEFF')?1:0;
 const d=parse(source.slice(bom),'Locale JSON'),root=unique(d,'Locale JSON');
 if(root.kind!=='object')throw Error('Use a JSON object as the locale root.');
 const groups=new Map(),starts=[0];
 for(let i=0;i<d.s.length;i++){
  if(d.s[i]==='\r'||d.s[i]==='\n'){
   if(d.s[i]==='\r'&&d.s[i+1]==='\n')i++;
   starts.push(i+1);
  }
 }
 function at(pos){
  let a=0,b=starts.length;
  while(a+1<b){const m=(a+b)>>1;if(starts[m]<=pos)a=m;else b=m;}
  return {line:a+1,column:pos-starts[a]+1};
 }
 let leaves=0,arrays=0,other=0;
 function walk(node,tokens){
  if(node.kind==='object'){for(const [k,v] of node.members)walk(v,[...tokens,k]);return;}
  if(node.kind==='array'){arrays++;return;}
  if(!node.literal.startsWith('"')){other++;return;}
  leaves++;
  // Only model an unescaped dot join of object-key segments. Pointer uses its own escaping.
  const flat=tokens.join('.'),pointer='/'+tokens.map(encodeToken).join('/');
  if(pointer.length>2048)throw Error('A JSON Pointer exceeds 2,048 characters.');
  if(!groups.has(flat))groups.set(flat,[]);
  groups.get(flat).push({pointer,...at(node.start),start:node.start+bom,end:node.end+bom});
 }
 walk(root,[]);
 return {leaves,arrays,other,collisions:[...groups].filter(([,members])=>members.length>1)};
}
function duplicateLocations(doc){
  const {s,dup}=parse(doc,'Source',null,true);
  const starts=[0];
  for(let i=0;i<s.length;i++){
    if(s[i]==='\r'||s[i]==='\n'){
      if(s[i]==='\r'&&s[i+1]==='\n')i++;
      starts.push(i+1);
    }
  }
  function location(start,end){
    let low=0,high=starts.length;
    while(low+1<high){
      const mid=(low+high)>>1;
      if(starts[mid]<=start)low=mid;else high=mid;
    }
    return {start,end,line:low+1,column:start-starts[low]+1};
  }
  // Traversal can find an inner duplicate before its enclosing duplicate key.
  return dup.sort((a,b)=>a[1]-b[1]).map(([path,pos,end,first])=>({
    path,...location(pos-1,end),first:location(...first)
  }));
}
function serialize(node){
  if(node.kind==='scalar')return node.literal;
  if(node.kind==='array')return '['+node.members.map(serialize).join(',')+']';
  return '{'+[...node.members].map(([k,v])=>JSON.stringify(k)+':'+serialize(v)).join(',')+'}';
}
const skuCurrent='[{"sku":"A","price":12.50},{"sku":"B","price":20}]';
const skuIncoming='[{"sku":"A","price":14.75},{"sku":"C","price":17}]';
const skuBadIncoming='[{"sku":"A","price":14.75},{"sku":"A","price":17}]';
function skuSnapshot(raw,label){
  const doc=parse(String(raw??'').replace(/^\uFEFF/,''),label),root=unique(doc,label);
  if(root.kind!=='array'||root.members.length>1200)throw Error(label+' needs an array of at most 1,200 SKU objects.');
  const scalar=n=>n?.kind==='scalar'?n.literal:'';
  const out=new Map();
  for(const [i,n] of root.members.entries()){
    const pos=i+1,where=label+' item '+pos;
    if(n.kind!=='object')throw Error(where+' must be an object.');
    const rawSku=scalar(n.members.get('sku'));
    if(!rawSku.startsWith('"'))throw Error(where+' needs a text SKU.');
    const sku=JSON.parse(rawSku);
    if(!sku||sku!==sku.trim()||/[\x00-\x1f\x7f]/.test(sku)||sku.length>160)throw Error(where+' needs a nonempty SKU without edge whitespace or control characters.');
    if(out.has(sku))throw Error(where+' repeats the SKU from item '+out.get(sku).pos+'.');
    const price=scalar(n.members.get('price'));
    const exact=price.startsWith('"')?JSON.parse(price):price;
    if(!/^(?:0|[1-9][0-9]{0,13})(?:\.[0-9]{1,2})?$/.test(exact))throw Error(where+' needs a nonnegative decimal price with up to two decimal places (same currency in both lists).');
    const [whole,fraction='']=exact.split('.');
    const minor=BigInt(whole+fraction.padEnd(2,'0'));
    out.set(sku,{pos,minor,display:whole+'.'+fraction.padEnd(2,'0')});
  }
  return out;
}
function skuPricePreview({current,incoming}){
  const before=skuSnapshot(current,'Current JSON'),after=skuSnapshot(incoming,'Incoming JSON');
  const rows=[],counts={new_sku:0,price_changed:0,same_price:0,omitted_keep:0};
  for(const [sku,a] of after){
    const b=before.get(sku),code=!b?'new_sku':b.minor===a.minor?'same_price':'price_changed';
    counts[code]++;
    if(code!=='same_price')rows.push({code,a,b});
  }
  for(const [sku,b] of before)if(!after.has(sku)){counts.omitted_keep++;rows.push({code:'omitted_keep',a:null,b});}
  return {counts,rows};
}
function skuPreviewReport(data){
  const {counts:c,rows}=skuPricePreview(data);
  return ['Adds: '+c.new_sku+'; price changes: '+c.price_changed+'; same price: '+c.same_price+'; omitted but retained: '+c.omitted_keep+'.',
    ...rows.slice(0,100).map(({code,a,b})=>code==='new_sku'?'Incoming item '+a.pos+': new SKU, price '+a.display+'.'
      :code==='price_changed'?'Current item '+b.pos+' → incoming item '+a.pos+': '+b.display+' → '+a.display+'.'
      :'Current item '+b.pos+': omitted from incoming data; retained in this upsert preview.'),
    ...(rows.length>100?['Showing the first 100 findings. CSV includes all position-only findings.']:[]),
    'Preview only: exact SKU, price fields and keep-on-omission policy. Other fields, the real importer, writes and rollback were not checked.'
  ].join('\n');
}
const integerDemo='[\n  {"id": 9007199254740991},\n  {"id": 9007199254740992},\n  {"id": 9007199254740993},\n  {"id": "9007199254740993"},\n  {"ratio": 1e2}\n]';
const integerTextControl='[\n  {"id": 9007199254740991},\n  {"id": "9007199254740992"},\n  {"id": "9007199254740993"},\n  {"id": "9007199254740993"},\n  {"ratio": 1e2}\n]';
const integerLabels={out_of_range:'would become non-finite as a JavaScript Number',
 rounded_integer:'changes integer value when read as a JavaScript Number',
 unsafe_exact_integer:'this integer is represented exactly, but is outside the safe-integer range'};
function integerReview(raw){
  const d=parse(raw,'Original JSON'),root=unique(d,'Original JSON'),hits=[];
  const byNumber=new Map(),collisions=[];
  let whole=0,other=0,strings=0;
  function walk(n){
    if(n.kind!=='scalar'){for(const v of n.members.values())walk(v);return;}
    if(n.literal.startsWith('"')){strings++;return;}
    if(!/^-?[0-9]/.test(n.literal))return;
    if(/[.eE]/.test(n.literal)){other++;return;}
    whole++;
    const approx=Number(n.literal);
    if(Number.isSafeInteger(approx))return;
    const issue=!Number.isFinite(approx)?'out_of_range':BigInt(approx)!==BigInt(n.literal)?'rounded_integer':'unsafe_exact_integer';
    const hit={at:n.start,end:n.start+n.literal.length,issue};
    hits.push(hit);
    // Distinct JSON integer tokens have unique spellings outside the safe range.
    // Keep one witness pair per finite result, not all O(n²) pairings.
    if(Number.isFinite(approx)){
      const first=byNumber.get(approx);
      if(!first)byNumber.set(approx,{literal:n.literal,hit});
      else if(!first.matched&&first.literal!==n.literal){
        first.matched=true;
        collisions.push([first.hit,hit]);
      }
    }
  }
  walk(root);
  let at=0,line=1,start=0;
  for(const h of hits){
    while(at<h.at){
      if(d.s[at]==='\r'||d.s[at]==='\n'){
        if(d.s[at]==='\r'&&d.s[at+1]==='\n')at++;
        line++;start=at+1;
      }
      at++;
    }
    h.line=line;h.column=h.at-start+1;
  }
  return {whole,other,strings,hits,collisions};
}
function index(raw,max,allowEnd=false){
  if(!/^(?:0|[1-9]\d{0,8})$/.test(raw))throw Error('Use a nonnegative array index with no leading zeros.');
  const n=Number(raw);
  if(n>max||(!allowEnd&&n===max))throw Error('Array index is out of range.');
  return n;
}
function schemaShape(node){
  if(node.kind==='scalar')return node.literal.startsWith('"')?JSON.stringify(JSON.parse(node.literal)):node.literal;
  if(node.kind==='array')return '['+node.members.map(schemaShape).join(',')+']';
  return '{'+[...node.members.keys()].sort().map(key=>JSON.stringify(key)+':'+schemaShape(node.members.get(key))).join(',')+'}';
}
function tupleCapture(raw,modern){
  const side=modern?'2020-12':'Legacy',label=side+' tuple',root=unique(parse(raw,label),label);
  if(root.kind!=='object')throw Error(label+' must be one schema object.');
  const members=root.members,dialect=members.get('$schema');
  if(dialect){
    const allowed=modern?/^https?:\/\/json-schema\.org\/draft\/2020-12\/schema#?$/:/^https?:\/\/json-schema\.org\/(?:draft-07\/schema|draft\/2019-09\/schema)#?$/;
    if(dialect.kind!=='scalar'||!dialect.literal.startsWith('"')||!allowed.test(JSON.parse(dialect.literal)))
      throw Error(label+' declares a different or unsupported $schema.');
  }
  const prefix=members.get(modern?'prefixItems':'items'),key=modern?'items':'additionalItems',tail=members.get(key);
  const isSchema=v=>v.kind==='object'||v.kind==='scalar'&&['true','false'].includes(v.literal);
  if(!prefix||prefix.kind!=='array'||!prefix.members.length||!prefix.members.every(isSchema))
    throw Error(label+' needs a nonempty '+(modern?'prefixItems array':'items array')+' of schemas.');
  if(!modern&&members.has('prefixItems'))throw Error('The legacy tuple also contains prefixItems; separate the two drafts first.');
  if(tail&&!isSchema(tail))throw Error(label+' '+key+' must be an object, true or false.');
  const mode=!tail||tail.literal==='true'?'unconstrained':tail.literal==='false'?'forbidden':'subschema';
  return {prefix:prefix.members,tail,mode,stale:modern&&members.has('additionalItems')};
}
globalThis.KitPack=[
  {id:'catalog-json-sku-price-upsert-preview',title:'Catalog JSON import preview: prices by SKU',zh:'商品目录 JSON 导入预览：按 SKU 核对价格',
   desc:'Read two local JSON lists and preview new SKUs, exact price changes, and which omitted products would be retained in an upsert. Stops on duplicate SKUs or unsupported prices; nothing is written.',
   zhDesc:'本地读取两份 JSON，对比新增 SKU、价格变更，以及增量更新时缺席但应保留的商品；拒绝重复 SKU 或不支持的价格，不写入目录。',
   evidence:['https://www.freelancer.com/api/projects/0.1/projects/40841297/?full_description=true','https://github.com/renivet-platform/renivet-backend/issues/116'],
   fields:[f('current','Current catalog JSON',''+skuCurrent,'area'),f('incoming','Incoming catalog JSON',''+skuIncoming,'area')],skuBadIncoming,
   isFictionalRun({current,incoming}){
     try{
       const canon=(s)=>serialize(unique(parse(String(s).replace(/^\uFEFF/,''),'Sample'),'Sample'));
       return canon(current)===skuCurrent&&canon(incoming)===skuIncoming;
     }catch{return false;}
   },
   run:skuPreviewReport,
   reviewCsv(values){return 'current_item,incoming_item,decision\r\n'+skuPricePreview(values).rows.map(({a,b,code})=>[b?.pos??'',a?.pos??'',code].join(',')+'\r\n').join('');},
   expected:'Adds: 1; price changes: 1; same price: 0; omitted but retained: 1.\nCurrent item 1 → incoming item 1: 12.50 → 14.75.\nIncoming item 2: new SKU, price 17.00.\nCurrent item 2: omitted from incoming data; retained in this upsert preview.\nPreview only: exact SKU, price fields and keep-on-omission policy. Other fields, the real importer, writes and rollback were not checked.'},
  {id:'json-schema-tuple-tail-migration-check',title:'JSON Schema tuple tail migration check',zh:'JSON Schema 元组尾项迁移核对',
   desc:'Compare one draft-07 or 2019-09 tuple with its 2020-12 revision. Spot dropped additionalItems rules, changed tuple slots, and an items tail that unexpectedly became unrestricted. Does not run a validator.',
   zhDesc:'对照同一个元组在 draft-07 或 2019-09 与 2020-12 的写法，定位尾项限制丢失、额外项目开放和前缀变化；不运行验证器。',
   evidence:[tupleGuide,'https://github.com/Apitomy/apitomy-data-models/issues/1229','https://github.com/pradeepmouli/x-to-zod/issues/232'],
   quickDemos:{
  "fixedExact": {
    "legacy": "{\"$schema\":\"http://json-schema.org/draft-07/schema#\",\"type\":\"array\",\"items\":[{\"type\":\"string\"}],\"additionalItems\":false,\"minItems\":1,\"maxItems\":1}",
    "modern": "{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"type\":\"array\",\"prefixItems\":[{\"type\":\"string\"}],\"items\":false,\"minItems\":1,\"maxItems\":1}"
  },
  "fixedLost": {
    "legacy": "{\"$schema\":\"http://json-schema.org/draft-07/schema#\",\"type\":\"array\",\"items\":[{\"type\":\"string\"}],\"additionalItems\":false,\"minItems\":1,\"maxItems\":1}",
    "modern": "{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"type\":\"array\",\"prefixItems\":[{\"type\":\"string\"}],\"minItems\":1,\"maxItems\":1}"
  },
  "restExact": {
    "legacy": "{\"$schema\":\"http://json-schema.org/draft-07/schema#\",\"type\":\"array\",\"items\":[{\"type\":\"string\"}],\"additionalItems\":{\"type\":\"boolean\"},\"minItems\":1}",
    "modern": "{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"type\":\"array\",\"prefixItems\":[{\"type\":\"string\"}],\"items\":{\"type\":\"boolean\"},\"minItems\":1}"
  },
  "restLost": {
    "legacy": "{\"$schema\":\"http://json-schema.org/draft-07/schema#\",\"type\":\"array\",\"items\":[{\"type\":\"string\"}],\"additionalItems\":{\"type\":\"boolean\"},\"minItems\":1}",
    "modern": "{\"$schema\":\"https://json-schema.org/draft/2020-12/schema\",\"type\":\"array\",\"prefixItems\":[{\"type\":\"string\"}],\"minItems\":1}"
  }
},
   isFictionalRun({legacy,modern}){return Object.values(this.quickDemos).some(pair=>pair.legacy===legacy&&pair.modern===modern);},
   fields:[f('legacy','Original draft-07 or 2019-09 tuple JSON','{"items":[{"type":"integer"}],"additionalItems":false}','area'),
     f('modern','Delivered draft 2020-12 tuple JSON','{"prefixItems":[{"type":"integer"}],"additionalItems":false}','area')],
   run({legacy,modern}){
     const a=tupleCapture(legacy,false),b=tupleCapture(modern,true),findings=[];
     if(a.prefix.length!==b.prefix.length)findings.push('Prefix length changed.');
     const changed=[];
     for(let i=0;i<Math.min(a.prefix.length,b.prefix.length);i++)if(schemaShape(a.prefix[i])!==schemaShape(b.prefix[i]))changed.push(i+1);
     if(changed.length)findings.push('Prefix schema spelling differs at slots: '+changed.join(', ')+'.');
     if(a.mode!==b.mode)findings.push('Tail rule changed.');
     if(a.mode==='subschema'&&b.mode==='subschema'&&schemaShape(a.tail)!==schemaShape(b.tail))findings.push('Tail subschema spelling differs.');
     if(b.stale)findings.push('The legacy additionalItems keyword remains in the 2020-12 input; it does not set the standard tail rule.');
     return 'Prefix positions: '+a.prefix.length+' → '+b.prefix.length+'.\nTail at supplied node: '+a.mode+' → '+b.mode+'.\n'+
       (findings.length?findings.join('\n'):'No differences in the compared tuple keywords.')+
       '\nStructural comparison only; other keywords, references and actual validation are not checked.';
   },expected:'Prefix positions: 1 → 1.\nTail at supplied node: forbidden → unconstrained.\nTail rule changed.\nThe legacy additionalItems keyword remains in the 2020-12 input; it does not set the standard tail rule.\nStructural comparison only; other keywords, references and actual validation are not checked.'},
  {id:'json-binary64-integer-precision-review',title:'JSON bare-integer precision before JavaScript import',zh:'JSON 裸整数进入 JavaScript 前的精度核对',
   desc:'Open original JSON to find bare whole numbers that round, become non-finite, or are exact but unsafe when read as JavaScript Numbers. Does not infer identifiers or inspect decimal/exponent forms.',
   zhDesc:'从原始 JSON 找到读成 JavaScript Number 时被舍入、溢出或虽精确但不安全的裸整数。不会猜测哪些值是编号，也不检查小数或指数写法。',
   evidence:[rfc(7493,'2.2'),'https://github.com/apache/rocketmq-dashboard/issues/4774','https://github.com/jt-mchorse/mcp-server-cookbook/issues/247'],
   fields:[f('doc','Original JSON (before formatting or spreadsheet import)',integerDemo,'area')],
   cleanIntegerFixture:integerTextControl,
   holdFailedFileInputs:true,discardPriorOnFile:true,failedFileLabels:{doc:'original JSON'},
   validateTextFile(text){unique(parse(text,'Original JSON'),'Original JSON');},
   isFictionalRun({doc}){
     const source=serialize(unique(parse(doc,'Original JSON'),'Original JSON'));
     return [integerDemo,integerTextControl].some(example=>serialize(parse(example,'Example').value)===source);
   },
   run({doc}){return this.runWithLocalPositions({doc}).text;},
   runWithLocalPositions({doc}){
     const {whole,strings,other,hits,collisions}=integerReview(doc);
     const position=h=>'line '+h.line+', column '+h.column;
     const text=['Bare integer tokens: '+whole+'; strings skipped: '+strings+'; decimal/exponent numbers skipped: '+other+'.',
       'Findings: '+hits.length+'.',
       'Finite Number collisions: '+collisions.length+'.',
       ...collisions.slice(0,20).map(([a,b])=>'Different integers at '+position(a)+' and '+position(b)+' become the same Number.'),
       ...(collisions.length>20?['Showing one pair for each of the first 20 collisions.']:[]),
       ...hits.slice(0,80).map(h=>'Line '+h.line+', column '+h.column+': '+integerLabels[h.issue]+'.'),
       ...(hits.length>80?['First 80 shown. Download the CSV for all positions.']:[]),
       'JavaScript Number import only; spreadsheet conversion and already lost digits cannot be verified.'].join('\n');
     const positions=collisions.slice(0,20).flatMap((pair,i)=>pair.map((h,k)=>({
       field:'doc',line:h.line,from:h.at,to:h.end,
       label:'Pair '+(i+1)+(k?' B':' A')+' · '+position(h)
     })));
     return {text,positions,summary:''};
   },
   reviewCsv({doc}){
     return ['line,column_utf16,character_utf16,issue_code',...integerReview(doc).hits.map(h=>[h.line,h.column,h.at+1,h.issue].join(','))].join('\r\n')+'\r\n';
   },
   expected:'Bare integer tokens: 3; strings skipped: 1; decimal/exponent numbers skipped: 1.\nFindings: 2.\nFinite Number collisions: 1.\nDifferent integers at line 3, column 10 and line 4, column 10 become the same Number.\nLine 3, column 10: this integer is represented exactly, but is outside the safe-integer range.\nLine 4, column 10: changes integer value when read as a JavaScript Number.\nJavaScript Number import only; spreadsheet conversion and already lost digits cannot be verified.'},
  {id:'json-pointer-exact-value-readback',title:'JSON Pointer exact value readback',zh:'JSON Pointer 原值定位核对',
   desc:'Resolve one or two RFC 6901 plain pointers in one JSON record. Show exact source slices without changing integer digits or escape sequences. Rejects duplicate names; no URI fragments or mutation.',
   zhDesc:'在同一条 JSON 记录中定位一个或两个 RFC 6901 普通指针并显示原始片段，保留整数位和转义。不处理重复成员名、URI 片段或修改数据。',
   evidence:[rfc(6901,'4')],
   fields:[f('doc','Source JSON',pointerDemo,'area'),
     f('pointer','Plain JSON Pointer; blank points to root','/orders/0/id'),
     f('other','Optional second pointer; blank skips comparison','')],
   holdFailedFileInputs:true,discardPriorOnFile:true,failedFileLabels:{doc:'source JSON'},
   validateTextFile(text){unique(parse(text,'Source'),'Source');},
   localePointerCase:{doc:localeDotDemo,pointer:'/checkout/title',other:''},
   reportPathReversed,
   reportPathCase:{doc:reportPathDemo,pointer:'/product/code',other:'/product.code'},
   isFictionalRun:({doc})=>[pointerDemo,localeDotDemo,reportPathDemo,reportPathReversed].includes(String(doc??'').replace(/^\uFEFF/,'').trim()),
   run({doc,pointer,other}){
     const d=parse(doc,'Source'),root=unique(d,'Source');
     const resolve=value=>{
       const raw=String(value??'');let n=root;
       if(raw.length>5000||(raw!==''&&!raw.startsWith('/')))throw Error('Use a plain pointer starting with /, or blank for root.');
       for(const part of raw===''?[]:raw.slice(1).split('/')){
         if(/~(?:[^01]|$)/.test(part))throw Error('A pointer tilde must begin ~0 or ~1.');
         const p=part.replace(/~1/g,'/').replace(/~0/g,'~');
         if(n.kind==='array')n=n.members[index(p,n.members.length)];
         else if(n.kind==='object'&&n.members.has(p))n=n.members.get(p);
         else throw Error('The pointer does not refer to an existing value.');
       }
       return d.s.slice(n.start,n.end);
     };
     const first=resolve(pointer);
     if(other==null||other==='')return first;
     const second=resolve(other);
     return 'First source slice:\n'+first+'\n\nSecond source slice:\n'+second+
       '\n\nSource text: '+(first===second?'identical.':'different.');
   },expected:'9007199254740993'},
  {id:'json-locale-dotted-key-collision-review',title:'Locale JSON dotted-key collision review',zh:'本地化 JSON 点号路径重名预检',
   desc:'Find string values at distinct JSON Pointers that would share a key when object segments are flattened with an unescaped dot. Does not transform locale data or predict framework behavior.',
   zhDesc:'找出不同 JSON Pointer 的字符串经无转义点号拼接后重名的位置。不修改翻译文件或推断框架行为。',
   evidence:['https://github.com/pyaephyomaungdev/json-link/discussions/15#discussioncomment-20171052',rfc(6901,'4')],
   fields:[f('doc','Locale JSON object',localeDotDemo,'area')],
   validateTextFile(text){localeDotReview(text);},
   discardPriorOnFile:true,
   localeValuePositions(doc){
    const {collisions}=localeDotReview(doc);
    return collisions.slice(0,40).flatMap(([,members],i)=>members.slice(0,16)
      .map(({line,column,start,end})=>({group:i+1,line,column,start,end})));
   },
   normalizeExample:(_key,text)=>String(text??'').replace(/^\uFEFF/,'').trim(),
   run({doc}){
    const {leaves,arrays,other,collisions}=localeDotReview(doc);
    const show=value=>{const s=JSON.stringify(value);return s.length>180?s.slice(0,180)+'… [shortened]':s;};
    return ['String leaves: '+leaves+'. Collision groups: '+collisions.length+'.',
     'Array subtrees skipped: '+arrays+'. Non-string scalars skipped: '+other+'.',
     ...collisions.slice(0,40).map(([flat,members])=>'Dot key '+show(flat)+': '+members.slice(0,16)
       .map(({pointer,line,column})=>show(pointer)+' (line '+line+', column '+column+')').join('; ')+(members.length>16?'; additional positions in CSV':'')+'.'),
     ...(collisions.length>40?['First 40 groups shown. Download positions for all groups.']:[]),
     'Unescaped dot join only. No keys or values were rewritten.'].join('\n');
   },
   reviewCsv({doc}){
    return ['group,line,column_utf16,issue_code',...localeDotReview(doc).collisions.flatMap(([,members],i)=>
      members.map(({line,column})=>[i+1,line,column,'dot_key_collision'].join(',')))].join('\r\n')+'\r\n';
   },
   expected:'String leaves: 3. Collision groups: 1.\nArray subtrees skipped: 0. Non-string scalars skipped: 0.\nDot key "checkout.title": "/checkout/title" (line 1, column 22); "/checkout.title" (line 1, column 55).\nUnescaped dot join only. No keys or values were rewritten.'},
  {id:'json-i-json-duplicate-member-review',title:'I-JSON duplicate member name review',zh:'I-JSON 重复成员名核对',
   desc:'Open the original JSON file locally and find repeated names after unescaping. Select the exact repeated key token before a formatter can discard it. Checks name uniqueness only, not all I-JSON rules.',
   zhDesc:'本地打开原始 JSON，在格式化丢掉重复成员前核对解转义后的名称，并直接选中重复键。仅检查名称唯一性，不验证全部 I-JSON 条件。',
   evidence:[rfc(7493,'2.3')],
   fields:[f('doc','JSON source','{"rows":[{"id":1,"\\u0069d":2},{"id":3}]}','area')],
   validateTextFile(text){
     if(text.replace(/\r\n?/g,'\n').length>50000)throw Error('Use JSON of at most 50,000 editor characters. The existing input was kept.');
   },
   duplicatePositions:duplicateLocations,
   nfcPairs(doc){
     const pairs=[];
     parse(doc,'Source',pairs);
     return pairs;
   },
   normalizeExample(key,value){
     return String(value??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
   },
   cleanFixture:cleanDuplicateExample,
   isFictionalRun({doc}){
     return [cleanDuplicateExample,'{"é":1,"e\\u0301":2}','{"é":1,"\\u00e9":2}'].includes(this.normalizeExample('doc',doc));
   },
   reviewCsv({doc}){
     return ['line,column_utf16,character_utf16,issue',...duplicateLocations(doc).map(({line,column,start})=>
       [line,column,start+1,'duplicate_member'].join(','))].join('\r\n')+'\r\n';
   },
   run({doc}){
     const hits=duplicateLocations(doc);
     if(!hits.length)return 'No repeated object member names after unescaping.';
     return hits.slice(0,80).map(({path,start})=>'Repeated member '+JSON.stringify(path.slice(0,2000))+(path.length>2000?' (pointer shortened)':'')+' at character '+(start+1)+' (1-based UTF-16).').join('\n')+
       (hits.length>80?'\nShowing 80 of '+hits.length+' repeats. Download the redacted CSV for every position.':'');
   },expected:'Repeated member "/rows/0/id" at character 18 (1-based UTF-16).'},
  {id:'json-merge-patch-null-deletion-preview',title:'JSON Merge Patch null and replacement preview',zh:'JSON Merge Patch 删除与替换预览',
   desc:'Apply RFC 7396 locally to a target and one patch. See how object members set to null are removed, arrays replace wholesale, and a non-object patch replaces the whole target. Preserves number lexemes and rejects duplicate names. Does not send a request.',
   zhDesc:'在本地对一个目标应用 RFC 7396：对象成员的 null 表示删除，数组整体替换，非对象补丁替换整个目标。保留数字原文并拒绝重复成员名。不发请求。',
   evidence:[rfc(7396,'2')],
   fields:[f('target','Target JSON','{"name":"Draft","shipping":{"note":"old","cost":9007199254740993},"items":[1,2]}','area'),
     f('patch','Merge Patch JSON','{"shipping":{"note":null},"items":[3]}','area')],
   run({target,patch}){
     const a=unique(parse(target,'Target'),'Target'),b=unique(parse(patch,'Patch'),'Patch');
     function merge(t,p){
       if(p.kind!=='object')return p;
       const members=t?.kind==='object'?new Map(t.members):new Map();
       for(const [k,v] of p.members){
         if(v.kind==='scalar'&&v.literal==='null')members.delete(k);
         else members.set(k,merge(members.get(k),v));
       }
       return {kind:'object',members};
     }
     return serialize(merge(a,b));
   },expected:'{"name":"Draft","shipping":{"cost":9007199254740993},"items":[3]}'},
  {id:'json-patch-array-move-index-preview',title:'JSON Patch array move index preview',zh:'JSON Patch 数组移动下标预览',
   desc:'Preview one RFC 6902 move between direct elements of a top-level array. Removes first, then inserts at the destination index in the shortened array. Use - to append. Does not support nested paths or multi-operation patches.',
   zhDesc:'预览 RFC 6902 对顶层数组直接元素的一次 move：先移除，再按缩短后的数组下标插入；用 - 追加。不处理嵌套路径或多操作补丁。',
   evidence:[rfc(6902,'4.4'),rfc(6902,'4.1')],
   fields:[f('array','Top-level JSON array','["A","B","C","D"]','area'),f('from','Move from zero-based index','1'),f('to','Destination index after removal, or -','3')],
   quickDemos:{
    checklistMove:{array:'["draft","review","ship"]',from:'0',to:'1'},
    checklistAppend:{array:'["draft","review","ship"]',from:'0',to:'-'}
   },
   isFictionalRun({array,from,to}){
    return from==='0'&&['1','-','2'].includes(to)&&/^\s*\[\s*"draft"\s*,\s*"review"\s*,\s*"ship"\s*\]\s*$/.test(array);
   },
   run({array,from,to}){
     const val=unique(parse(array,'Array'),'Array');
     if(val.kind!=='array')throw Error('Supply a top-level array.');
     const list=val.members.slice(),i=index(from,list.length),[el]=list.splice(i,1),
       j=to==='-'?list.length:index(to,list.length,true);
     list.splice(j,0,el);
     return serialize({kind:'array',members:list});
   },expected:'["A","C","D","B"]'},
  {id:'json-text-sequence-frame-review',title:'JSON text sequence frame review',zh:'JSON 文本序列 RS 帧核对',
   desc:'Inspect a UTF-8 JSON text sequence as hex bytes. Reports records after 1E and notices about missing encoder LF or a primitive that may be truncated. Retains per-record failures and keeps scanning. Not NDJSON or a recovery tool.',
   zhDesc:'用十六进制检查 UTF-8 JSON 文本序列，逐条报告 1E 后的记录、是否缺编码末尾 LF，以及原子值可能截断。坏记录不会阻断后续检查；不处理 NDJSON 或修复。',
   evidence:[rfc(7464,'2.1'),rfc(7464,'2.4')],
   fields:[f('bytes','JSON text sequence hex','1e 7b 7d 0a 1e 31 32 1e 74 72 75 65 0a','area')],
   run({bytes}){
     const raw=String(bytes??'');
     if(raw.length>30000)throw Error('Hex preview is limited to 30,000 characters.');
     const s=raw.trim().replace(/[ \t\r\n]/g,'').toLowerCase();
     if(!/^(?:[0-9a-f]{2})+$/.test(s)||!s.startsWith('1e'))throw Error('Supply hex bytes starting with an RS (1E).');
     const frames=[];let buf=[];
     for(const b of s.match(/../g)){
       if(b==='1e'){if(buf.length)frames.push(buf);buf=[];}
       else buf.push(b);
     }
     if(buf.length)frames.push(buf);
     if(frames.length>400)throw Error('Preview at most 400 nonempty frames.');
     return frames.map((payload,i)=>{
       const label='Record '+(i+1)+': ';
       let text,v;
       try{text=decodeURIComponent(payload.map(x=>'%'+x).join(''));}catch{return label+'invalid UTF-8.';}
       try{v=parse(text,'Record').value;}catch{return label+'invalid JSON.';}
       if(v.kind==='scalar'&&!v.literal.startsWith('"')&&!/[ \r\n\t]$/.test(text))
         return label+'primitive lacks trailing JSON whitespace; may be truncated.';
       return label+(payload.at(-1)==='0a'?'valid JSON with ending LF.':'valid JSON but missing encoder LF.');
     }).join('\n')||'No records found after record separators.';
   },expected:'Record 1: valid JSON with ending LF.\nRecord 2: primitive lacks trailing JSON whitespace; may be truncated.\nRecord 3: valid JSON with ending LF.'}
];
})();
