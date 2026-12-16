(() => {
'use strict';
const spec='https://spec.openapis.org/oas/v3.1.1.html';
const uri='https://www.rfc-editor.org/rfc/rfc6570.html';
const f=(key,label,value,type='text')=>[key,label,value,type];
function json(raw,label){
  const s=String(raw??'');
  if(!s.length||s.length>100000)throw Error('Paste '+label+' as JSON, up to 100,000 characters.');
  try{return JSON.parse(s);}catch(_){throw Error('Use valid JSON for '+label+'.');}
}
function obj(x){return x!==null&&typeof x==='object'&&!Array.isArray(x);}
function list(x,label,valid,cap=1000){
  if(!Array.isArray(x)||x.length>cap||!x.every(valid))throw Error('Invalid '+label+' array (up to '+cap+' entries).');
  return x;
}
const str=x=>typeof x==='string';
function template(raw,label,path=false){
  const s=String(raw??'').trim();
  if(!s.length||s.length>2000||(path&&(!s.startsWith('/')||/[?#]/.test(s)))||/[\r\n\t ]/.test(s))
    throw Error(label+' requires a nonempty '+(path?'path starting with / without query or fragment.':'template without whitespace.'));
  const re=/\{([^{}\s/]+)\}/g;
  const names=[...s.matchAll(re)].map(m=>m[1]),shape=s.replace(re,'\u0000');
  if(/[{}]/.test(shape)||s.includes('\u0000'))throw Error('Use balanced, nonempty template variables on '+label+'.');
  return {s,names:[...new Set(names)],shape};
}
const quoted=a=>a.length?a.map(x=>JSON.stringify(x)).join(', '):'none';
const locations=['path','query','header','cookie'];
function params(raw,label){
  return list(json(raw,label),label,x=>obj(x)&&typeof x.name==='string'&&x.name.length>0&&locations.includes(x.in)&&(!Object.hasOwn(x,'required')||typeof x.required==='boolean'));
}
const paramkey=x=>JSON.stringify([x.in,x.name]);
const paramlabel=x=>x.in+' '+JSON.stringify(x.name);
const enc=s=>encodeURIComponent(s).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const token=/^[A-Za-z0-9!#$%&'+.^_`|~-]+$/;
globalThis.KitPack=[
  {id:'openapi-path-parameter-binding-review',title:'OpenAPI path parameter binding review',zh:'OpenAPI 路径占位符参数绑定核对',
   desc:'Compare placeholders in one ordinary API path to the already effective in:path parameter declarations. Each path parameter must be required; does not resolve inherited parameters or references.',
   zhDesc:'对照一个普通 API 路径的占位符与已合并的 in:path 参数声明，核对 required:true。不合并继承声明或解析引用。',
   evidence:[spec+'#path-templating',spec+'#parameter-object'],
   fields:[f('path','OpenAPI path template','/orders/{orderId}/items/{itemId}'),
     f('defs','Effective parameter definitions as a JSON array','[{"name":"orderId","in":"path","required":true},{"name":"itemId","in":"path"},{"name":"note","in":"query"}]','area')],
   run({path,defs}){
     const t=template(path,'Path',true),p=params(defs,'effective parameters').filter(x=>x.in==='path'),m=new Map(),bad=[];
     for(const x of p){if(m.has(x.name))bad.push('Duplicate path declaration: '+JSON.stringify(x.name)+'.');else m.set(x.name,x);}
     for(const n of t.names){
       if(!m.has(n))bad.push('Missing path declaration: '+JSON.stringify(n)+'.');
       else if(m.get(n).required!==true)bad.push('Path parameter '+JSON.stringify(n)+' must set required:true.');
     }
     for(const n of m.keys())if(!t.names.includes(n))bad.push('Path declaration has no placeholder: '+JSON.stringify(n)+'.');
     return 'Distinct placeholders: '+t.names.length+'; path declarations: '+p.length+'; findings: '+bad.length+'.'+(bad.length?'\n'+bad.join('\n'):'');
   },expected:'Distinct placeholders: 2; path declarations: 2; findings: 1.\nPath parameter "itemId" must set required:true.'},
  {id:'openapi-equivalent-path-template-review',title:'OpenAPI equivalent path template review',zh:'OpenAPI 路径模板同形冲突核对',
   desc:'Group path templates that differ only in placeholder names. Reports equivalent invalid paths, not all ambiguous routes or framework matching order.',
   zhDesc:'找出仅占位符名字不同、其余层级和字面文本相同的路径模板。不是所有路由歧义或框架匹配优先级的检查器。',
   evidence:[spec+'#path-templating-matching',spec+'#paths-object'],
   fields:[f('paths','One OpenAPI path per line','/pets/{petId}\n/pets/{name}\n/pets/mine\n/archive/{year}/data.{ext}','area')],
   run({paths}){
     const rows=String(paths??'').trim().split(/\r?\n/).filter(x=>x.trim());
     if(!rows.length||rows.length>1000)throw Error('Provide 1 to 1,000 paths.');
     const groups=new Map(),seen=new Set();
     for(const line of rows){
       const {shape,s}=template(line,'Path',true);
       if(seen.has(s))throw Error('The same path appears twice. Enter each path once, even if it has several methods.');
       seen.add(s);
       if(!groups.has(shape))groups.set(shape,[]);
       groups.get(shape).push(s);
     }
     const clashes=[...groups.values()].filter(a=>a.length>1);
     return 'Paths checked: '+rows.length+'; equivalent groups: '+clashes.length+'.'+clashes.map(a=>'\nEquivalent: '+quoted(a)+'.').join('');
   },expected:'Paths checked: 4; equivalent groups: 1.\nEquivalent: "/pets/{petId}", "/pets/{name}".'},
  {id:'openapi-operation-parameter-override-review',title:'OpenAPI operation parameter override review',zh:'OpenAPI 操作级参数覆盖核对',
   desc:'Merge two explicit parameter lists by the exact pair of name and in. An operation declaration overrides its path-item counterpart, not other locations or omitted declarations. Ref entries must be pre-resolved.',
   zhDesc:'按 name/in 精确配对合并两个显式参数表，操作级声明覆盖同位置同名参数；不能借省略删除继承参数。引用请先解析。',
   evidence:[spec+'#operation-object',spec+'#path-item-object'],
   fields:[f('base','Path Item parameters JSON array','[{"in":"query","name":"page"},{"in":"path","name":"id","required":true}]','area'),
     f('op','Operation parameters JSON array','[{"in":"query","name":"page","required":true},{"in":"header","name":"page"}]','area')],
   run({base,op}){
     const a=params(base,'Path Item parameters'),b=params(op,'Operation parameters'),m=new Map(),changes=[],relaxed=[],seen=new Set();
     for(const x of a){const k=paramkey(x);if(m.has(k))throw Error('Path Item repeats '+paramlabel(x)+'.');m.set(k,{x,source:'Path Item'});}
     for(const x of b){
       const k=paramkey(x);
       if(seen.has(k))throw Error('Operation repeats '+paramlabel(x)+'.');
       seen.add(k);
       if(m.has(k)){
         changes.push(paramlabel(x));
         if(x.in==='query'&&m.get(k).x.required===true&&x.required!==true)relaxed.push(paramlabel(x));
       }
       m.set(k,{x,source:'Operation'});
     }
     return 'Effective parameters: '+m.size+'. Overrides: '+(changes.join(', ')||'none')+'.'+
       (relaxed.length?'\nRequired on Path Item but optional on Operation: '+relaxed.join(', ')+'.':'')+
       [...m.values()].map(({x,source})=>'\n'+paramlabel(x)+' — '+source+'; required '+(x.required===true?'true':'not set to true')+'.').join('');
   },expected:'Effective parameters: 3. Overrides: query "page".\nquery "page" — Operation; required true.\npath "id" — Path Item; required true.\nheader "page" — Operation; required not set to true.'},
  {id:'openapi-form-query-serialization-preview',title:'OpenAPI form query serialization preview',zh:'OpenAPI form 查询参数序列化预览',
   desc:'Preview form serialization of a nonempty flat array or object for allowReserved:false. Compare exploded and comma-separated shapes, with data characters percent-encoded. Does not send the query.',
   zhDesc:'预览 allowReserved:false 时扁平非空数组或对象的 form 序列化，区分 explode 与逗号拼接，数据字符百分号编码。不发送查询。',
   evidence:[spec+'#style-values',uri+'#section-3.2.8'],
   fields:[f('key','Query parameter name','tags'),f('value','Flat JSON array or object of strings','["red,blue","linen & silk"]'),f('explode','explode: true or false','true')],
   run({key,value,explode}){
     const name=String(key??'').trim(),v=json(value,'query value'),mode=String(explode??'').trim();
     if(!name||name.length>300||!['true','false'].includes(mode))throw Error('Supply a name and explode true or false.');
     const ar=Array.isArray(v),items=ar?v:obj(v)?Object.entries(v):[];
     if(!items.length||items.length>1000||!(ar?items.every(str):items.every(([k,x])=>k&&str(x))))throw Error('Use a nonempty flat array of strings or object with nonempty keys and string values.');
     let q;
     try{
       const p=enc(name);
       q=mode==='true'?(ar?items.map(x=>p+'='+enc(x)):items.map(([k,x])=>enc(k)+'='+enc(x))).join('&'):
         p+'='+(ar?items:items.flat()).map(enc).join(',');
     }catch(_){throw Error('Use complete Unicode characters in keys and values.');}
     return 'Form query (explode='+mode+'): '+q+'.\nPreview only; no request was sent.';
   },expected:'Form query (explode=true): tags=red%2Cblue&tags=linen%20%26%20silk.\nPreview only; no request was sent.'},
  {id:'openapi-response-code-precedence-review',title:'OpenAPI response code precedence review',zh:'OpenAPI 响应状态码声明优先级',
   desc:'Find the documented response for a status code: explicit status first, then an uppercase xXX range, then default. Does not check actual response parsing or network results.',
   zhDesc:'按具体状态码、对应大写 xXX 范围、default 的优先级找声明。不解析实际响应，不调用 API。',
   evidence:[spec+'#responses-object'],
   fields:[f('status','Observed HTTP status code','201'),f('declared','Defined response keys as JSON array','["default","2XX","201","404"]')],
   run({status,declared}){
     const s=String(status??'').trim(),keys=json(declared,'response keys');
     if(Array.isArray(keys)&&keys.some(k=>typeof k==='string'&&/^[1-5](?:xx|Xx|xX)$/.test(k)))
       throw Error('Use uppercase XX in a response range, for example 4XX, not 4xx.');
     const a=list(keys,'response key',x=>typeof x==='string'&&(/^[1-5](?:\d{2}|XX)$/.test(x)||x==='default'));
     if(!/^[1-5]\d{2}$/.test(s))throw Error('Supply a three-digit status from 100 to 599.');
     const seen=new Set(a);if(seen.size!==a.length)throw Error('Response keys must not repeat.');
     const q=s[0]+'XX',r=seen.has(s)?s:seen.has(q)?q:seen.has('default')?'default':'';
     return r?'HTTP '+s+' uses response key '+JSON.stringify(r)+'.\nMatch level: '+(r===s?'explicit status.':r===q?'status range.':'default fallback.'):'HTTP '+s+' has no supplied response declaration.';
   },expected:'HTTP 201 uses response key "201".\nMatch level: explicit status.'},
  {id:'openapi-server-variable-substitution-review',title:'OpenAPI server variable substitution review',zh:'OpenAPI 服务地址变量与默认值核对',
   desc:'Substitute literal server variables with supplied string values or declared defaults. Checks enum membership and missing definitions. Prints the result without validating live URLs, escaping values or contacting the server.',
   zhDesc:'用已给字符串值或声明默认值替换服务模板变量，核对枚举与缺失定义。只展示替换结果，不检查在线地址、不编码或发请求。',
   evidence:[spec+'#server-object',spec+'#server-variable-object'],
   fields:[f('server','Server URL template','https://{region}.example/{version}'),
     f('definitions','Server Variable definitions in JSON','{"region":{"default":"eu","enum":["eu","us"]},"version":{"default":"v1"}}','area'),
     f('values','Optional overrides as JSON object','{"region":"us"}')],
   run({server,definitions,values}){
     const t=template(server,'Server URL'),d=json(definitions,'server variable definitions'),o=json(values,'overrides'),chosen=new Map();
     if(!obj(d)||!obj(o)||Object.keys(o).some(k=>!t.names.includes(k)))throw Error('Use JSON objects; all override names must occur in the template.');
     for(const n of t.names){
       const v=Object.hasOwn(d,n)?d[n]:null;
       if(!obj(v)||!Object.hasOwn(v,'default')||!str(v.default))throw Error('Variable '+JSON.stringify(n)+' requires a string default.');
       const m=Object.hasOwn(o,n)?o[n]:v.default;
       if(!str(m))throw Error('Server overrides must be strings.');
       if(Object.hasOwn(v,'enum')){
         const e=list(v.enum,'enum values',str);
         if(!e.includes(v.default))throw Error('Variable '+JSON.stringify(n)+' has a default outside its enum.');
         if(!e.includes(m))throw Error('Variable '+JSON.stringify(n)+' has a supplied value outside its enum.');
       }
       chosen.set(n,m);
     }
     return 'Substituted server URL: '+t.s.replace(/\{([^{}]+)\}/g,(_,n)=>chosen.get(n))+'.\nVariables substituted: '+chosen.size+'. No URL was contacted.';
   },expected:'Substituted server URL: https://us.example/v1.\nVariables substituted: 2. No URL was contacted.'},
  {id:'openapi-operation-id-uniqueness-review',title:'OpenAPI operationId uniqueness review',zh:'OpenAPI operationId 唯一性核对',
   desc:'Find exactly repeated operationId values in a copied operation inventory. IDs are case-sensitive. Reports missing IDs separately as a tooling concern, not a mandatory spec error.',
   zhDesc:'在复制的操作清单中按大小写敏感规则找重复 operationId。缺失单独标为工具链关注点，并非规范强制错误。',
   evidence:[spec+'#operation-object'],
   fields:[f('rows','JSON array of [operation label, operationId or null] pairs','[["GET /items","listItems"],["GET /stock","listItems"],["GET /other","ListItems"],["POST /items",null]]','area')],
   run({rows}){
     const a=list(json(rows,'operation rows'),'operation row',x=>Array.isArray(x)&&x.length===2&&str(x[0])&&x[0].length>0&&(str(x[1])||x[1]===null)),g=new Map(),no=[];
     if(!a.length)throw Error('Supply at least one operation row.');
     for(const [label,id] of a)if(id===null)no.push(label);else{if(!g.has(id))g.set(id,[]);g.get(id).push(label);}
     const d=[...g].filter(([,x])=>x.length>1);
     return 'Operations checked: '+a.length+'; repeated IDs: '+d.length+'.'+d.map(([id,x])=>'\n'+JSON.stringify(id)+': '+quoted(x)+'.').join('')+'\nMissing ID (optional): '+quoted(no)+'.';
   },expected:'Operations checked: 4; repeated IDs: 1.\n"listItems": "GET /items", "GET /stock".\nMissing ID (optional): "POST /items".'},
  {id:'openapi-content-media-type-match-review',title:'OpenAPI content media type specificity review',zh:'OpenAPI 内容媒体类型优先匹配',
   desc:'Select the most specific parameter-free OpenAPI content key for an observed Content-Type. Exact type/subtype wins over type/*, then */*. Header parameters are not used in this limited check.',
   zhDesc:'为已观察的 Content-Type 选择最具体的无参数 content 键：精确类型优先于 type/*，再到 */*。此检查不评估头部参数。',
   evidence:[spec+'#request-body-object',spec+'#response-object'],
   fields:[f('observed','Observed Content-Type (optional header parameters)','application/json; charset=utf-8'),
     f('declared','Declared bare content keys as JSON array','["*/*","application/*","application/json"]')],
   run({observed,declared}){
     function mime(raw,wild){
       const a=String(raw??'').trim().toLowerCase().split('/');
       if(a.length!==2||!(token.test(a[0])||wild&&a[0]==='*')||!(token.test(a[1])||wild&&a[1]==='*')||a[0]==='*'&&a[1]!=='*')
         throw Error('Use bare type/subtype tokens or supported */* and type/* content keys.');
       return a;
     }
     const v=mime(String(observed??'').split(';',1)[0],false),a=list(json(declared,'content keys'),'content key',str),m=new Map();
     for(const k of a){
       const s=mime(k,true).join('/');if(m.has(s))throw Error('Content keys repeat the same type and subtype.');
       m.set(s,k);
     }
     const order=[v.join('/'),v[0]+'/*','*/*'],chosen=order.find(k=>m.has(k));
     return 'Observed media type: '+v.join('/')+'.\n'+(chosen?'Most specific supplied key: '+JSON.stringify(m.get(chosen))+'.':'No supplied bare content key matches.')+
       (v[0]==='application'&&v[1].endsWith('+json')&&chosen!==order[0]&&m.has('application/json')
         ?'\nThe +json suffix does not make application/json an exact match. Check for '+order[0]+' in this content map.':'');
   },expected:'Observed media type: application/json.\nMost specific supplied key: "application/json".'},
  {id:'openapi-security-requirement-alternatives',title:'OpenAPI security requirement alternatives review',zh:'OpenAPI 安全要求备选声明核对',
   desc:'Check which documented AND/OR security alternatives a set of already satisfied scheme names covers. Detects optional anonymous branches; no credentials, OAuth scope evaluation, or requests.',
   zhDesc:'核对已满足的方案名称能覆盖哪些文档 AND/OR 备选，并识别匿名选项。不要输入凭据；不判断 OAuth scope 或实际鉴权。',
   evidence:[spec+'#security-requirement-object',spec+'#operation-object'],
   fields:[f('req','Effective security requirement objects (JSON array)','[{"oauth":["read"],"key":[]},{"session":[]},{}]','area'),
     f('names','Already satisfied scheme names, including their scopes (JSON array)','["oauth"]')],
   run({req,names}){
     const a=list(json(req,'security alternatives'),'security requirement',x=>obj(x)&&Object.values(x).every(y=>Array.isArray(y)&&y.length<=500&&y.every(str)),500);
     const got=new Set(list(json(names,'satisfied names'),'satisfied name',str));
     const out=[],ok=[];
     for(const [i,row] of a.entries()){
       const keys=Object.keys(row),m=keys.filter(k=>!got.has(k));
       if(!m.length)ok.push(i+1);
       out.push('Alternative '+(i+1)+': '+(!keys.length?'anonymous.':m.length?'missing '+quoted(m)+'.':'all supplied scheme names satisfied.'));
     }
     return a.length?'Covered alternatives: '+(ok.join(', ')||'none')+'.\n'+out.join('\n'):'No security requirement in the supplied effective list.';
   },expected:'Covered alternatives: 3.\nAlternative 1: missing "key".\nAlternative 2: missing "session".\nAlternative 3: anonymous.'},
  {id:'openapi-response-header-name-review',title:'OpenAPI response header name review',zh:'OpenAPI 响应头名称大小写与保留项核对',
   desc:'Find case-insensitive duplicate response header names and Content-Type entries that the OpenAPI headers map ignores. Does not parse HTTP messages or infer whether repeated runtime headers are permitted.',
   zhDesc:'找响应 headers 声明中大小写不敏感的重复字段与被忽略的 Content-Type 条目。不解析实际 HTTP 响应或判断重复报头能否出现。',
   evidence:[spec+'#response-object','https://www.rfc-editor.org/rfc/rfc9110.html#section-5.1'],
   fields:[f('headers','Declared response header names as JSON array','["ETag","etag","Content-Type","X-Request-ID"]')],
   run({headers}){
     const a=list(json(headers,'response header names'),'header name',x=>str(x)&&/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(x)),seen=new Map(),out=[];
     for(const x of a){
       const k=x.toLowerCase();
       if(k==='content-type')out.push(JSON.stringify(x)+' is ignored in the OpenAPI response headers map; use content.');
       else if(seen.has(k))out.push(JSON.stringify(x)+' repeats '+JSON.stringify(seen.get(k))+' by HTTP field-name comparison.');
       else seen.set(k,x);
     }
     return 'Declared header names: '+a.length+'; findings: '+out.length+'.'+(out.length?'\n'+out.join('\n'):'');
   },expected:'Declared header names: 4; findings: 2.\n"etag" repeats "ETag" by HTTP field-name comparison.\n"Content-Type" is ignored in the OpenAPI response headers map; use content.'},
];
})();
