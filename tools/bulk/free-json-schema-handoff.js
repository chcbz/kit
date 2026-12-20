(() => {
'use strict';
const validation='https://json-schema.org/draft/2020-12/json-schema-validation';
const core='https://json-schema.org/draft/2020-12/json-schema-core';
const f=(key,label,value,type='text')=>[key,label,value,type];
function parse(raw,label,reviver){
  const s=String(raw??'');
  if(!s.length||s.length>100000)throw Error('Paste '+label+' as JSON (up to 100,000 characters).');
  try{return JSON.parse(s,reviver);}catch(e){if(e instanceof SyntaxError)throw Error('Invalid JSON for '+label+'.');throw e;}
}
function record(value,label){
  if(value===null||typeof value!=='object'||Array.isArray(value))throw Error(label+' must be a JSON object.');
  return value;
}
function names(value,label,cap=1500){
  if(!Array.isArray(value)||value.length>cap||!value.every(x=>typeof x==='string'))throw Error(label+' must be a JSON array of up to '+cap+' property names.');
  if(new Set(value).size!==value.length)throw Error(label+' must not repeat a property name.');
  return value;
}
function count(raw,label,limit=1000000){
  const s=String(raw??'').trim();
  if(!/^\d{1,12}$/.test(s)||Number(s)>limit)throw Error(label+' requires an integer from 0 through '+limit+'.');
  return Number(s);
}
function optional(raw,label){
  return String(raw??'').trim()===''?null:count(raw,label);
}
class ExactNumber{
  constructor(raw,label){
    const s=String(raw??'').trim(),m=/^(-?)(0|[1-9]\d*)(?:\.(\d+))?(?:[eE]([+-]?\d{1,6}))?$/.exec(s);
    if(!m||s.length>2100||Math.abs(Number(m[4]||0))>5000)throw Error(label+' requires a JSON number literal of at most 2,100 characters and exponent magnitude at most 5,000.');
    let q=(m[2]+(m[3]||'')).replace(/^0+/,'');
    if(!q){this.m=0n;this.e=0;return;}
    const r=q.replace(/0+$/,'');
    this.m=BigInt(m[1]+r);this.e=Number(m[4]||0)-(m[3]||'').length+q.length-r.length;
  }
  key(){return this.m+'e'+this.e;}
}
function exactParse(s,label){
  s=String(s??'');
  if(!s.length||s.length>100000)throw Error('Paste '+label+' as JSON (up to 100,000 characters).');
  // Keep numeric lexemes on browsers without the JSON.parse reviver source argument.
  const str=/"(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y,
    atom=/(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/y;
  let i=0,n=0;
  function space(){while(i<s.length&&/[ \t\r\n]/.test(s[i]))i++;}
  function fail(){throw Error('Invalid JSON for '+label+' at character '+(i+1)+'.');}
  function token(re){
    re.lastIndex=i;const m=re.exec(s);
    if(!m)fail();i=re.lastIndex;return m[0];
  }
  function node(d){
    space();
    if(d>70||++n>20000)throw Error('Use depth 70 or less and up to 20,000 nested values.');
    const c=s[i];
    if(c==='"')return JSON.parse(token(str));
    if(c==='{'||c==='['){
      i++;space();
      const obj=c==='{',end=obj?'}':']',out=obj?Object.create(null):[];
      if(s[i]!==end)while(true){
        if(obj){
          const k=JSON.parse(token(str));
          if(Object.hasOwn(out,k))throw Error('Use unique object member names; remove the repeated name '+JSON.stringify(k)+'.');
          space();if(s[i++]!==':')fail();
          out[k]=node(d+1);
        }else out.push(node(d+1));
        space();if(s[i]!==',')break;
        i++;space();
      }
      if(s[i++]!==end)fail();return out;
    }
    const q=token(atom);
    return q==='null'?null:q==='true'?true:q==='false'?false:new ExactNumber(q,'Instance number');
  }
  const v=node(0);space();if(i!==s.length)fail();return v;
}
function kind(x){
  if(x instanceof ExactNumber)return x.e>=0?'integer':'number';
  if(x===null)return 'null';
  return Array.isArray(x)?'array':typeof x;
}
function fingerprint(x,visit,d=0){
  visit(d);
  if(x instanceof ExactNumber)return 'n'+x.key();
  if(x===null)return 'null';
  if(Array.isArray(x))return '['+x.map(y=>fingerprint(y,visit,d+1)).join(',')+']';
  if(typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+fingerprint(x[k],visit,d+1)).join(',')+'}';
  return JSON.stringify(x);
}
const describe=xs=>xs.map(x=>JSON.stringify(x)).join(', ');
const accentCases={
  combiningAccent:{data:'"e\\u0301"',min:'0',max:'1'},
  composedAccent:{data:'"\\u00e9"',min:'0',max:'1'}
};
globalThis.KitPack=[
  {id:'json-schema-required-presence-review',title:'JSON Schema required property presence review',zh:'JSON Schema 必填属性存在性核对',
   desc:'Check presence of the listed required properties, separately noting those whose value is null. Required tests presence; a separate type or other constraint can reject a null value.',
   zhDesc:'对照 required 检查属性是否存在，并另列值为 null 的字段。required 只看存在；null 能否通过由其他约束决定。',
   evidence:[validation+'#name-required'],
   fields:[f('data','Instance as a JSON object','{"order":"A17","email":null}','area'),f('required','Required property names as a JSON array','["order","email","currency"]')],
   run({data,required}){
     const o=record(parse(data,'instance'),'Instance'),a=names(parse(required,'required'),'Required names'),missing=a.filter(k=>!Object.hasOwn(o,k)),nulls=a.filter(k=>Object.hasOwn(o,k)&&o[k]===null);
     return 'Required names: '+a.length+'; present: '+(a.length-missing.length)+'.\nMissing: '+(missing.length?describe(missing):'none')+
       '.\nPresent with null (presence passes): '+(nulls.length?describe(nulls):'none')+'.';
   },expected:'Required names: 3; present: 2.\nMissing: "currency".\nPresent with null (presence passes): "email".'},
  {id:'json-schema-dependent-required-review',title:'JSON Schema dependentRequired trigger review',zh:'JSON Schema 条件必填触发核对',
   desc:'Find dependentRequired rules triggered by present properties, even if the trigger value is false or null. Reports missing names per trigger without interpreting dependentSchemas.',
   zhDesc:'按属性是否存在触发 dependentRequired，即使值为 false 或 null 也算存在。不处理 dependentSchemas。',
   evidence:[validation+'#name-dependentrequired'],
   fields:[f('data','Instance object JSON','{"billing":null,"ship":false,"street":"Example"}','area'),
     f('rules','dependentRequired object JSON','{"billing":["postcode","street"],"ship":["carrier"]}','area')],
   quickDemos:{
     presenceAbsent:{data:'{}',rules:'{"ship":["carrier"]}'},
     presenceFalse:{data:'{"ship":false}',rules:'{"ship":["carrier"]}'},
     presenceNull:{data:'{"ship":false,"carrier":null}',rules:'{"ship":["carrier"]}'},
   },
   isFictionalRun({data,rules}){
     try{
       const canonical=s=>JSON.stringify(Object.entries(JSON.parse(s)).sort(([a],[b])=>a.localeCompare(b)));
       return Object.values(this.quickDemos).some(d=>canonical(d.data)===canonical(data)&&canonical(d.rules)===canonical(rules));
     }catch{return false;}
   },
   run({data,rules}){
     const o=record(parse(data,'instance'),'Instance'),d=record(parse(rules,'dependentRequired'),'dependentRequired'),list=Object.entries(d);
     if(list.length>500)throw Error('Use up to 500 trigger properties.');
     let active=0,problems=0;const out=[];
     for(const [prop,items] of list){
       const n=names(items,'Dependency names',80);
       if(!Object.hasOwn(o,prop))continue;
       active++;const missing=n.filter(k=>!Object.hasOwn(o,k));
       if(missing.length){problems++;out.push('Trigger '+JSON.stringify(prop)+': missing '+describe(missing)+'.');}
     }
     return 'Triggered rules: '+active+'; triggers with missing dependencies: '+problems+'.'+(out.length?'\n'+out.join('\n'):'');
   },expected:'Triggered rules: 2; triggers with missing dependencies: 2.\nTrigger "billing": missing "postcode".\nTrigger "ship": missing "carrier".'},
  {id:'json-schema-no-additional-property-review',title:'JSON Schema additionalProperties false readback',zh:'JSON Schema 禁止额外属性核对',
   desc:'Check extra keys when one subschema has explicit properties and additionalProperties:false, without patternProperties. Does not combine property sets from other subschemas or evaluate property values.',
   zhDesc:'核对同一个子 Schema 里只有显式 properties、additionalProperties:false 且无 patternProperties 时的额外键。不合并其他子 Schema 或检查属性值。',
   evidence:[core+'#name-additionalproperties'],
   fields:[f('data','Instance JSON document','{"order":"A17","note":null,"debug":true}','area'),
     f('pointer','JSON Pointer to one object or an array of objects (blank for root)',''),
     f('allowed','Explicit property names for the selected object as a JSON array','["order","note"]')],
   quickDemos:{
     lines:{data:'{"lines":[{"sku":"A","qty":1},{"sku":"B","qty":2,"debug":null},{"sku":"C","qty":1,"tax/id":"X"}]}',pointer:'/lines',allowed:'["sku","qty"]'},
     cleanLines:{data:'{"lines":[{"sku":"A","qty":1},{"sku":"B","qty":2},{"sku":"C","qty":1}]}',pointer:'/lines',allowed:'["sku","qty"]'},
     root:{data:'{"profile":{"mode":"fast","debug":true}}',pointer:'',allowed:'["profile"]'},
     nested:{data:'{"profile":{"mode":"fast","debug":true}}',pointer:'/profile',allowed:'["mode"]'},
     fixed:{data:'{"profile":{"mode":"fast"}}',pointer:'/profile',allowed:'["mode"]'}
   },
   isFictionalRun(input){
     return Object.values(this.quickDemos).some(d=>Object.keys(d).every(k=>input[k]===d[k]));
   },
   run({data,allowed,pointer=''}){
     let value=parse(data,'instance');
     if(pointer!==''){
       if(pointer.length>2048||!pointer.startsWith('/')||/~(?![01])/.test(pointer))
         throw Error('Use a plain JSON Pointer starting with / (up to 2,048 characters). Escape ~ as ~0 and / as ~1.');
       const parts=pointer.slice(1).split('/');
       for(const [i,part] of parts.entries()){
         const key=part.replace(/~1/g,'/').replace(/~0/g,'~');
         if(Array.isArray(value)&&!/^(?:0|[1-9][0-9]*)$/.test(key))
           throw Error('Pointer step '+(i+1)+' needs a zero-based array index without leading zeros.');
         if(!value||typeof value!=='object'||!Object.hasOwn(value,key))
           throw Error('Pointer step '+(i+1)+' does not exist in the instance.');
         value=value[key];
       }
     }
     if(Array.isArray(value)){
       if(!value.length)throw Error('No JSON objects to check in the selected array. An empty array is not necessarily invalid.');
       const allowedKeys=new Set(names(parse(allowed,'explicit properties'),'Explicit properties'));
       let findings=0,affected=0;
       const paths=[];
       for(const [i,item] of value.entries()){
         const keys=Object.keys(record(item,'Array item at index '+i));
         const before=findings;
         for(const key of keys){
           if(allowedKeys.has(key))continue;
           findings++;
           if(paths.length<20){
             const token=key.replace(/~/g,'~0').replace(/\//g,'~1');
             paths.push(JSON.stringify(pointer+'/'+i+'/'+token));
           }
         }
         if(findings>before)affected++;
       }
       return 'Objects checked: '+value.length+'; objects with extra keys: '+affected+
         '; additionalProperties findings: '+findings+'.'+
         (findings?'\nUnexpected properties (JSON Pointer):\n'+paths.join('\n'):'')+
         (findings>paths.length?'\nMore paths not shown: '+(findings-paths.length)+'.':'');
     }
     const o=record(value,pointer?'Selected value':'Instance');
     const s=new Set(names(parse(allowed,'explicit properties'),'Explicit properties')),keys=Object.keys(o);
     const ex=keys.filter(k=>!s.has(k));
     const path=ex.length?pointer+'/'+ex[0].replace(/~/g,'~0').replace(/\//g,'~1'):'';
     return (pointer?'Selected object: '+JSON.stringify(pointer)+'\n':'')+
       'Checked instance properties: '+keys.length+'; additionalProperties findings: '+ex.length+'.'+
       (ex.length?'\nAdditional names: '+describe(ex)+'.\nFirst unexpected property (JSON Pointer): '+JSON.stringify(path):'');
   },expected:'Checked instance properties: 3; additionalProperties findings: 1.\nAdditional names: "debug".\nFirst unexpected property (JSON Pointer): "/debug"'},
  {id:'json-schema-unevaluated-property-coverage',title:'JSON Schema unevaluated property coverage',zh:'JSON Schema 属性评估覆盖核对',
   desc:'Compare an instance with property annotations from successful schema evaluation. See why a property named only in a failed anyOf branch can be unevaluated. Does not run a schema or infer annotations.',
   zhDesc:'对照实例与成功求值的属性注解。用 anyOf 样例核对只在失败分支声明的属性。不会执行 Schema 或推导注解。',
   evidence:[core+'#name-unevaluatedproperties'],
   fields:[f('data','Instance object JSON','{"mode":"delivery","address":"Sample address","code":"SAMPLE"}','area'),
     f('groups','JSON array of successful evaluated-property name arrays','[["mode"],["address"]]','area')],
   run({data,groups}){
     const keys=Object.keys(record(parse(data,'instance'),'Instance')),a=parse(groups,'annotation groups'),known=new Set();
     if(!Array.isArray(a)||a.length>500)throw Error('Use a JSON array of up to 500 property-name groups.');
     for(const group of a)for(const k of names(group,'Annotation group',500))known.add(k);
     const actual=new Set(keys),left=keys.filter(k=>!known.has(k)),unseen=[...known].filter(k=>!actual.has(k));
     return 'Instance properties: '+keys.length+'; covered: '+(keys.length-left.length)+'.\nUnevaluated instance names: '+(left.length?describe(left):'none')+
       '.\nSupplied annotation names absent from instance: '+(unseen.length?describe(unseen):'none')+'.';
   },expected:'Instance properties: 3; covered: 2.\nUnevaluated instance names: "code".\nSupplied annotation names absent from instance: none.'},
  {id:'json-schema-contains-match-count-review',title:'JSON Schema contains match count review',zh:'JSON Schema contains 匹配项数量核对',
   desc:'Use already evaluated contains match indices to check minContains and maxContains. Indices are zero-based; does not evaluate the contains subschema.',
   zhDesc:'用已求值的 contains 匹配索引核对 minContains/maxContains。索引从零开始，不执行 contains 子 Schema。',
   evidence:[validation+'#name-mincontains',validation+'#name-maxcontains',core+'#name-contains'],
   fields:[f('size','Array length','7'),f('indices','Matched zero-based indices as JSON array','[0,4,6]'),f('min','minContains; blank defaults to 1','1'),f('max','maxContains; blank has no limit','2')],
   run({size,indices,min,max}){
     const n=count(size,'Array length'),lo=optional(min,'minContains')??1,hi=optional(max,'maxContains'),s=exactParse(indices,'match indices');
     if(!Array.isArray(s)||s.length>3000||s.some(x=>!(x instanceof ExactNumber)||x.m<0n||x.e<0||x.e>6||x.m*10n**BigInt(x.e)>=BigInt(n))||
        new Set(s.map(x=>x.key())).size!==s.length)
       throw Error('Use distinct zero-based match indices within the supplied array length.');
     return 'Matched items: '+s.length+'. Allowed count: '+lo+' through '+(hi??'unbounded')+'.\n'+
       (hi!==null&&lo>hi?'The lower bound exceeds the upper bound; no count can satisfy both.':s.length<lo?'Below minContains.':hi!==null&&s.length>hi?'Above maxContains.':'Match count fits.');
   },expected:'Matched items: 3. Allowed count: 1 through 2.\nAbove maxContains.'},
  {id:'json-schema-prefixitem-type-review',title:'JSON Schema prefixItems type readback',zh:'JSON Schema 元组前缀类型核对',
   desc:'Compare existing array items with simple type names for their prefix positions. Missing slots are not rejected by prefixItems; extra items can be reported separately if items:false.',
   zhDesc:'按前缀位置核对实际数组项的简单类型。prefixItems 本身不要求长度；若设 items:false，则另报后续额外项。',
   evidence:[core+'#name-prefixitems',core+'#name-items',validation+'#name-type'],
   fields:[f('data','Instance array JSON','["A17",2.0,true,"late"]','area'),
     f('types','Prefix type names in order as JSON array','["string","integer","number"]'),f('tail','Tail items: allow or forbid','forbid')],
   run({data,types,tail}){
     const a=exactParse(data,'instance array'),t=parse(types,'type list'),mode=String(tail??'').trim(),valid=['array','object','string','integer','number','boolean','null'];
     if(!Array.isArray(a)||!Array.isArray(t)||!t.length||t.length>500||!t.every(x=>valid.includes(x))||!['allow','forbid'].includes(mode))
       throw Error('Supply an array, one or more simple prefix type names, and allow or forbid.');
     const out=[];for(let i=0;i<Math.min(a.length,t.length);i++){
       const k=kind(a[i]);if(k!==t[i]&&!(t[i]==='number'&&k==='integer'))out.push('Index '+i+': '+k+' is not '+t[i]+'.');
     }
     const extra=Math.max(a.length-t.length,0);
     return 'Existing prefix items checked: '+Math.min(a.length,t.length)+'. Type findings: '+out.length+'.'+(out.length?'\n'+out.join('\n'):'')+
       '\nItems beyond prefix: '+extra+(extra&&mode==='forbid'?' (forbidden by supplied tail rule).':'.');
   },expected:'Existing prefix items checked: 3. Type findings: 1.\nIndex 2: boolean is not number.\nItems beyond prefix: 1 (forbidden by supplied tail rule).'},
  {id:'json-schema-string-length-codepoint-review',title:'JSON Schema string length in code points',zh:'JSON Schema 字符串码位长度核对',
   desc:'Compare a JSON string’s Unicode character count to minLength and maxLength, not UTF-16 code units or grapheme clusters. Rejects unpaired surrogates in the supplied text.',
   zhDesc:'按 Unicode 字符统计 JSON 字符串长度并比对 minLength/maxLength，不按 UTF-16 单元或视觉字形计。拒绝孤立代理码位。',
   evidence:[validation+'#name-minlength',validation+'#name-maxlength'],
   fields:[f('data','String as a JSON value','"A😀e\\u0301"'),f('min','minLength; blank defaults to 0','0'),f('max','maxLength; blank has no limit','3')],
   quickDemos:accentCases,
   isFictionalRun:({data})=>Object.values(accentCases).some(x=>x.data===data)||data==='"A😀e\\u0301"',
   run({data,min,max}){
     const s=parse(data,'string'),lo=optional(min,'minLength')??0,hi=optional(max,'maxLength');
     if(typeof s!=='string'||/[\uD800-\uDFFF]/u.test(s))throw Error('Use a JSON string containing complete Unicode code points.');
     const verdict=n=>hi!==null&&hi<lo?'No string can satisfy these contradictory bounds.':
       n<lo?'Below minLength.':hi!==null&&n>hi?'Above maxLength.':'Character count fits the supplied bounds.';
     const n=[...s].length;
     const lines=['Unicode code points: '+n+'; UTF-16 units: '+s.length+'.',verdict(n)];
     for(const form of ['NFC','NFD']){
       const alternate=s.normalize(form);
       if(alternate===s)continue;
       const count=[...alternate].length;
       lines.push('If normalized to '+form+': '+count+' code point'+(count===1?'':'s')+'. '+verdict(count));
     }
     if(lines.length>2)lines.push('The first result uses the original string. Normalization is not a JSON Schema length rule.');
     return lines.join('\n');
   },expected:'Unicode code points: 4; UTF-16 units: 5.\nAbove maxLength.\nIf normalized to NFC: 3 code points. Character count fits the supplied bounds.\nThe first result uses the original string. Normalization is not a JSON Schema length rule.'},
  {id:'json-schema-exact-multipleof-preview',title:'JSON Schema exact decimal multipleOf review',zh:'JSON Schema 精确小数 multipleOf 核对',
   desc:'Check whether a number divided by a positive multipleOf constraint is an exact integer. Handles decimal and scientific notation without floating-point rounding or numeric coercion.',
   zhDesc:'判断输入数值除以正数 multipleOf 是否为整数。支持小数与科学记数法，不做浮点近似或字符串强制转换。',
   evidence:[validation+'#name-multipleof'],
   fields:[f('value','Instance number as a JSON number literal','0.3'),f('step','Positive multipleOf number','0.1')],
   quickDemos:{negativeInstance:{value:'-0.75',step:'0.25'},notDivisible:{value:'-0.75',step:'0.2'},negativeStep:{value:'-0.75',step:'-0.25'}},
   isFictionalRun({value,step}){return Object.values(this.quickDemos).some(x=>x.value===value&&x.step===step);},
   run({value,step}){
     const v=new ExactNumber(value,'Instance number'),s=new ExactNumber(step,'multipleOf');
     if(s.m<=0n)throw Error('multipleOf must be greater than zero.');
     const e=v.e-s.e,pow=n=>10n**BigInt(n),a=e>=0?v.m*pow(e):v.m,b=e>=0?s.m:s.m*pow(-e);
     return 'Exact quotient is '+(a%b===0n?'an integer. multipleOf passes.':'not an integer. multipleOf fails.');
   },expected:'Exact quotient is an integer. multipleOf passes.'},
  {id:'json-schema-uniqueitems-equality-review',title:'JSON Schema uniqueItems equality review',zh:'JSON Schema 数组深层重复项核对',
   desc:'Find equal array items using nested value equality: object member order is irrelevant, array order matters, and JSON number tokens compare exactly. Use JSON with unique object member names.',
   zhDesc:'按嵌套值相等找出数组重复项；对象键顺序不影响结果，数组顺序有影响，数字使用精确值。输入对象请不要包含重复键。',
   evidence:[validation+'#name-uniqueitems',core+'#name-instance-equality'],
   fields:[f('data','Instance JSON array (unique object member names)','[{"x":1,"y":2},{"y":2.0,"x":1e0},[1,2],[2,1],9007199254740992,9007199254740993]','area')],
   run({data}){
     const a=exactParse(data,'instance array');
     if(!Array.isArray(a)||a.length>2500)throw Error('Use a JSON array of up to 2,500 top-level items.');
     const keys=new Map();let n=0;
     const visit=d=>{if(d>70||++n>20000)throw Error('Use depth 70 or less and up to 20,000 nested values.');};
     for(const [i,v] of a.entries()){
       const k=fingerprint(v,visit);
       if(!keys.has(k))keys.set(k,[]);keys.get(k).push(i);
     }
     const repeated=[...keys.values()].filter(x=>x.length>1);
     return 'Items: '+a.length+'; equality groups repeated: '+repeated.length+'.'+repeated.map(x=>'\nEqual zero-based indices: '+x.join(', ')+'.').join('');
   },expected:'Items: 6; equality groups repeated: 1.\nEqual zero-based indices: 0, 1.'},
  {id:'json-schema-oneof-branch-outcome-review',title:'JSON Schema oneOf branch outcome review',zh:'JSON Schema oneOf 分支结论核对',
   desc:'Reconcile copied boolean validation outcomes for oneOf. Exactly one true branch passes; zero or multiple matches fail. Does not execute branches, resolve references or choose a discriminator.',
   zhDesc:'核对已知 oneOf 分支的布尔结果：恰好一个通过才成立。此工具不执行分支、不解析引用、不猜分流字段。',
   evidence:[core+'#name-oneof'],
   fields:[f('checks','One boolean per branch as JSON array in schema order','[false,true,true,false]')],
   run({checks}){
     const a=parse(checks,'branch outcomes');
     if(!Array.isArray(a)||!a.length||a.length>1500||a.some(x=>typeof x!=='boolean'))throw Error('Use a JSON array of 1 to 1,500 boolean branch outcomes.');
     const v=a.flatMap((x,i)=>x?[i+1]:[]);
     return 'Valid branch positions (one-based): '+(v.join(', ')||'none')+'.\n'+
       (v.length===1?'oneOf passes: exactly one branch is valid.':v.length===0?'oneOf fails: no branch is valid.':'oneOf fails: '+v.length+' branches are valid, so the match is ambiguous.');
   },expected:'Valid branch positions (one-based): 2, 3.\noneOf fails: 2 branches are valid, so the match is ambiguous.'},
];
})();
