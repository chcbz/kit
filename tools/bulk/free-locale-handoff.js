(() => {
'use strict';
const rfc='https://www.rfc-editor.org/rfc/rfc4647.html', http='https://www.rfc-editor.org/rfc/rfc9110.html';
const gnu='https://github.com/autotools-mirror/gettext/blob/374543d1b18483852240384fe8aa953be48ccb23/gettext-tools/doc/gettext.texi';
const f=(k,l,v,t='text')=>[k,l,v,t];
const str=x=>typeof x==='string',nat=x=>Number.isSafeInteger(x)&&x>=0;
const validTag=/^[a-z]{1,8}(?:-[a-z0-9]{1,8})*$/i;
function strInput(x,label){
  const s=String(x??'').trim();if(!s.length||s.length>50000)throw Error('Enter '+label+' (up to 50,000 characters).');return s;
}
function arr(x,label,test){
  let a;try{a=JSON.parse(strInput(x,label));}catch(_){throw Error('Enter valid JSON for '+label+'.');}
  if(!Array.isArray(a)||a.length>2000||!a.every(test))throw Error('Invalid '+label+' array (up to 2,000 entries).');return a;
}
function tag(s,label,wild=false){
  const x=strInput(s,label);
  if(!(validTag.test(x)||wild&&x==='*'))throw Error('Supply a basic language range or tag as specified; use hyphens, not underscores.');
  return x.toLowerCase();
}
const tags=x=>arr(x,'available language tags',v=>str(v)&&validTag.test(v));
const q=a=>a.length?a.map(x=>JSON.stringify(x)).join(', '):'none';
function messageKeyReview(rows){
  const entries=arr(rows,'message keys',x=>Array.isArray(x)&&x.length===2&&(x[0]===null||str(x[0]))&&str(x[1])&&x[1]!=='');
  if(!entries.length)throw Error('Add at least one non-header message row.');
  const groups=new Map();
  entries.forEach((pair,i)=>{
    const key=JSON.stringify(pair);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(i+1);
  });
  return {count:entries.length,repeats:[...groups].filter(([,positions])=>positions.length>1)};
}
const poExample=['msgid ""','msgstr ""','"Content-Type: text/plain; charset=UTF-8\\n"','',
  'msgctxt "menu"','msgid ""','"Open"','msgstr "Ouvrir"','',
  'msgctxt ""','msgid "Open"','msgstr "Ouvert"','',
  '#~ msgctxt "archive"','#~ msgid "Open"','#~ msgstr "Ancien"','',
  'msgctxt "menu"','msgid "Open"','msgstr "Afficher"'].join('\n');
const poControl=poExample.replace('msgctxt "menu"\nmsgid "Open"','msgctxt "button"\nmsgid "Open"');
const poNormalized=s=>String(s??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
function poKeyReview(source){
  const text=poNormalized(source);
  if(!text.trim()||text.length>160000||text.includes('\0'))throw Error('Open or paste one UTF-8 PO file, up to 160,000 characters.');
  const groups=new Map(),findings=[];
  const escapes={a:'\x07',b:'\b',f:'\f',n:'\n',r:'\r',t:'\t',v:'\v','"':'"','\\':'\\'};
  let draft=null,headers=0,active=0;
  const fail=(line,reason)=>{throw Error('PO line '+line+': '+reason);};
  function string(raw,line){
    if(!/^"(?:[^"\\\u0000-\u001f]|\\[^\u0000-\u001f])*"$/.test(raw))
      fail(line,'expected one complete PO string on this line.');
    return raw.slice(1,-1).replace(/\\(.)/gu,(_,c)=>{
      if(!Object.hasOwn(escapes,c))fail(line,'escape not supported by this source-line check.');
      return escapes[c];
    });
  }
  function finish(){
    if(!draft)return;
    const {fields,translations,line}=draft;
    if(!fields.has('msgid')||!translations.size)fail(draft.start,'entry needs a message ID and translation directive.');
    const ctx=fields.has('msgctxt')?fields.get('msgctxt').join(''):null,id=fields.get('msgid').join('');
    if(ctx===null&&id===''){
      if(++headers>1||fields.has('msgid_plural'))fail(line,'expected at most one ordinary catalog header.');
      const charset=translations.get('singular')?.join('').match(/^Content-Type:[^\r\n]*\bcharset\s*=\s*"?([\w-]+)/im)?.[1];
      if(charset&&!/^UTF-?8$/i.test(charset))fail(line,'the header declares a non-UTF-8 or placeholder charset.');
    }else{
      active++;
      const key=JSON.stringify([ctx,id]),first=groups.get(key);
      if(first)findings.push([first,line]);else groups.set(key,line);
    }
    draft=null;
  }
  text.split('\n').forEach((entry,i)=>{
    const line=i+1,s=entry.trim();
    if(!s||s.startsWith('#')){
      if(draft&&(s.startsWith('#~')||(draft.translations.size&&!s.startsWith('#'))))finish();
      return;
    }
    if(s.startsWith('"')){
      if(!draft?.target)fail(line,'continuation does not follow a PO directive.');
      draft.target.push(string(s,line));
      return;
    }
    const m=/^(msgctxt|msgid_plural|msgid|msgstr(?:\[(\d{1,9})\])?)[ \t]+(.*)$/.exec(s);
    if(!m)fail(line,'expected a supported PO message directive; domain directives are not checked.');
    const [,name,slot,raw]=m, value=string(raw,line);
    if(draft?.translations.size&&(name==='msgctxt'||name==='msgid'))finish();
    draft??={start:line,line,fields:new Map(),translations:new Map(),target:null};
    const {fields,translations}=draft;
    if(name.startsWith('msgstr')){
      if(!fields.has('msgid')||fields.has('msgid_plural')!==(slot!==undefined))
        fail(line,'translation directive does not match the singular or plural message.');
      const key=slot===undefined?'singular':String(Number(slot));
      if(translations.has(key))fail(line,'translation directive is repeated.');
      draft.target=[value];translations.set(key,draft.target);
    }else{
      if(fields.has(name)||translations.size||
        (name==='msgctxt'&&fields.size)||(name==='msgid_plural'&&!fields.has('msgid')))
        fail(line,'unexpected or repeated message directive.');
      if(name==='msgid')draft.line=line;
      draft.target=[value];fields.set(name,draft.target);
    }
  });
  finish();
  if(!active)throw Error('No active non-header messages found.');
  return {active,findings};
}
function mo(raw){
  const source=strInput(raw,'28 GNU MO header bytes'),flat=source.replace(/\s/g,'');
  if(!/^[0-9a-f]{56}$/i.test(flat))throw Error('Paste exactly the first 28 bytes in hexadecimal.');
  const bytes=Uint8Array.from(flat.match(/../g),s=>parseInt(s,16)),d=new DataView(bytes.buffer),magic=d.getUint32(0);
  if(magic!==0x950412de&&magic!==0xde120495)throw Error('The first four bytes are not GNU MO magic.');
  const little=magic===0xde120495, u=i=>d.getUint32(i,little),revision=u(4);
  return {little,major:revision>>>16,minor:revision&65535,n:u(8),a:u(12),b:u(16),hs:u(20),ho:u(24)};
}
const demo='de 12 04 95 00 00 00 00 02 00 00 00 1c 00 00 00 2c 00 00 00 00 00 00 00 00 00 00 00';
const supported=m=>m.major===0&&m.minor===0;
globalThis.KitPack=[
 {id:'locale-basic-language-range-filter',title:'Basic language range filter',zh:'语言范围基础筛选',
  desc:'Filter an available language-tag inventory using one RFC 4647 basic range. Exact or hyphen-boundary prefixes match; this is not tag registration validation or single-choice lookup.',
  zhDesc:'按一个 RFC 4647 基础范围筛选已有语言标签列表，匹配精确标签或连字符边界前缀，不验证标签注册或选择单一语言。',evidence:[rfc+'#section-3.3.1'],
  fields:[f('range','One basic range','en'),f('available','Available tags as JSON array','["en","en-AU","eng","zh","EN-GB"]')],
  run({range,available}){const r=tag(range,'language range',true),a=tags(available),m=a.filter(s=>r==='*'||s.toLowerCase()===r||s.toLowerCase().startsWith(r+'-'));return 'Matches: '+m.length+' of '+a.length+'.\n'+q(m);},
  expected:'Matches: 3 of 5.\n"en", "en-AU", "EN-GB"'},
 {id:'locale-lookup-truncation-preview',title:'Language lookup truncation preview',zh:'语言回退截短路径预览',
  desc:'Preview RFC 4647 lookup for one concrete range and an explicit default. Tests progressively shorter candidates as exact available tags and removes stranded extension singletons.',
  zhDesc:'预览 RFC 4647 单一语言范围及显式默认值的查找回退：逐级截短并删除落单扩展单字符，与可用标签精确比较。',evidence:[rfc+'#section-3.4'],
  fields:[f('range','One concrete lookup range','de-DE-x-phonebk'),f('available','Available tags as JSON array','["en","de","de-AT"]'),f('fallback','Explicit default tag','en')],
  run({range,available,fallback}){const r=tag(range,'lookup range'),a=tags(available),fb=tag(fallback,'default tag'),map=new Map();
    for(const s of a)if(!map.has(s.toLowerCase()))map.set(s.toLowerCase(),s);
    if(!map.has(fb))throw Error('Default tag must be in the available list.');
    if(r.length>255)throw Error('Use a lookup range of at most 255 characters.');
    const trace=[],p=r.split('-');let result;
    while(p.length){const k=p.join('-');trace.push(k);if(map.has(k)){result=map.get(k);break;}p.pop();while(p.length&&p.at(-1).length===1)p.pop();}
    const primary=r.split('-')[0];
    const related=result||primary.length===1?[]:[...map].filter(([k])=>k!==fb&&k.startsWith(primary+'-')).map(([,v])=>v);
    const note=related.length?'\nSame primary language, not selected ('+related.length+'): '+q(related.slice(0,8))+(related.length>8?' …':'')+'.':'';
    return 'Tried: '+trace.join(' → ')+'.\nSelected: '+JSON.stringify(result??map.get(fb))+(result?' (lookup).':' (default).')+note;},
  expected:'Tried: de-de-x-phonebk → de-de → de.\nSelected: "de" (lookup).'},
 {id:'accept-language-quality-weight-review',title:'Accept-Language quality weight review',zh:'Accept-Language 权重与排除项核对',
  desc:'Read the explicit HTTP quality weights, including omitted defaults and q=0 exclusions. Does not negotiate a locale or resolve overlapping ranges; same-weight entries are not ranked.',
  zhDesc:'读取 HTTP 语言偏好的显式权重、默认权重和 q=0 排除项。不协商语言、不解决范围重叠；同权重不推定优先级。',evidence:[http+'#section-12.4.2',http+'#section-12.5.4'],
  fields:[f('header','Accept-Language field value','fr-CA, fr;q=0.8, en;q=0.500, *;q=0')],
  run({header}){const pieces=strInput(header,'an Accept-Language field value').replace(/^Accept-Language:[ \t]*/i,'').split(','),bins=new Map(),seen=new Set();
    if(pieces.length>500)throw Error('Supply at most 500 field members.');
    for(const x of pieces){if(!x.trim())continue;
      const m=/^([^ \t;]+)(?:[ \t]*;[ \t]*q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?$/i.exec(x.trim());
      if(!m)throw Error('Use a basic range and optional q=0 through q=1 with no more than three decimal places.');
      const k=tag(m[1],'language range',true),weight=Math.round(Number(m[2]??'1')*1000);
      if(seen.has(k))throw Error('Repeated range '+JSON.stringify(k)+'; supply unique ranges.');seen.add(k);
      if(!bins.has(weight))bins.set(weight,[]);bins.get(weight).push(m[1]);
    }
    if(!seen.size)throw Error('Provide at least one nonempty range.');
    const conflicts=[];
    let count=0;
    for(const denied of bins.get(0)||[]){
      const a=denied.toLowerCase();
      for(const [weight,ranges] of bins){
        if(!weight)continue;
        for(const allowed of ranges){
          const b=allowed.toLowerCase();
          if(a==='*'||b==='*'||a.startsWith(b+'-')||b.startsWith(a+'-')){
            count++;
            if(count<=10)conflicts.push(denied+' (q=0) / '+allowed+' (q>0)');
          }
        }
      }
    }
    const groups=[...bins.keys()].sort((a,b)=>b-a).map(n=>'q='+(n/1000).toFixed(3)+(n===0?' (excluded)':'')+': '+q(bins.get(n))).join('\n');
    if(!count)return groups;
    return [groups,'Overlapping basic ranges: '+count+(count>10?' (first 10 shown)':'')+'.',
      ...conflicts,'Check the server matching policy. No language selected.'].join('\n');},
  expected:'q=1.000: "fr-CA"\nq=0.800: "fr"\nq=0.500: "en"\nq=0.000 (excluded): "*"\nOverlapping basic ranges: 3.\n* (q=0) / fr-CA (q>0)\n* (q=0) / fr (q>0)\n* (q=0) / en (q>0)\nCheck the server matching policy. No language selected.'},
 {id:'gettext-mo-byte-order-revision',title:'GNU MO byte order and revision readback',zh:'GNU MO 字节序与版本读取',
  desc:'Decode the fixed prefix of a compiled GNU gettext message catalog from its first 28 bytes. Reports endianness, major/minor revision and catalog string count, not string contents.',
  zhDesc:'读取编译后的 GNU gettext MO 目录前 28 字节，识别字节序、主次版本和条目数，不读取消息内容。',evidence:[gnu+'#L5485'],
  fields:[f('header','First 28 bytes as hex',demo,'area')],
  run({header}){const m=mo(header);return 'Byte order: '+(m.little?'little-endian':'big-endian')+'.\nRevision: '+m.major+'.'+m.minor+'.\nBase string descriptor count: '+m.n+'.';},
  expected:'Byte order: little-endian.\nRevision: 0.0.\nBase string descriptor count: 2.'},
 {id:'gettext-mo-table-bounds-review',title:'GNU MO descriptor table bounds review',zh:'GNU MO 字符串描述符表边界核对',
  desc:'Compare revision 0.0 original/translated descriptor table and optional hash table byte intervals to the actual catalog length. Checks fixed-header overlap and nonempty table overlaps, not string offsets.',
  zhDesc:'按实际目录字节数核对 0.0 版原始、翻译描述符表和可选哈希表的区间，检查越界以及非空表之间或与固定文件头的重叠。',evidence:[gnu+'#L5485'],
  fields:[f('header','First 28 bytes as hex',demo,'area'),f('length','Actual catalog byte length','59')],
  run({header,length}){const m=mo(header),s=strInput(length,'actual byte length'),n=Number(s);
    if(!supported(m))throw Error('This bounds review covers MO revision 0.0 only.');
    if(!/^\d+$/.test(s)||!nat(n)||n<28)throw Error('Catalog length must be an integer of at least 28 bytes.');
    const rows=[['Original descriptors',m.a,m.n*8],['Translation descriptors',m.b,m.n*8],['Hash words',m.ho,m.hs*4]],bad=[];
    const lines=rows.map(([name,start,size])=>{if(!size)return name+': empty.';const end=start+size;if(start<28||end>n)bad.push(name+' outside file data.');return name+': ['+start+', '+end+').';});
    for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){const [a,x,w]=rows[i],[b,y,h]=rows[j];if(w&&h&&x<y+h&&y<x+w)bad.push(a+' overlap '+b.toLowerCase()+'.');}
    return lines.join('\n')+'\nFindings: '+bad.length+'.'+(bad.length?'\n'+bad.join('\n'):'');},
  expected:'Original descriptors: [28, 44).\nTranslation descriptors: [44, 60).\nHash words: empty.\nFindings: 1.\nTranslation descriptors outside file data.'},
 {id:'gettext-context-message-key-collision',title:'Gettext contextual message key collision review',zh:'Gettext 消息上下文键冲突核对',
  desc:'Check whether active message rows repeat the exact pair of optional context and singular msgid. Null (absent context) and empty string context are distinct. Input is an extracted inventory, not a PO file.',
  zhDesc:'核对已提取的有效消息中是否有相同的可选上下文加单数 msgid；null 上下文与空字符串上下文不同。不解析整份 PO 文件。',evidence:[gnu+'#L1548'],
  fields:[f('rows','JSON [context or null, singular msgid] pairs','[[null,"Open"],["","Open"],["menu","Open"],["menu","Open"]]','area')],
  run({rows}){const {count,repeats}=messageKeyReview(rows);
    return 'Active message rows: '+count+'. Repeated keys: '+repeats.length+'.'+repeats.map(([k,r])=>'\n'+k+': rows '+r.join(', ')+'.').join('');},
  reviewCsv({rows}){
    const {repeats}=messageKeyReview(rows);
    return 'first_inventory_position,repeated_inventory_position,issue\r\n'+repeats.flatMap(([,positions])=>
      positions.slice(1).map(position=>[positions[0],position,'repeated_context_message_key'].join(',')+'\r\n')).join('');
  },
  expected:'Active message rows: 4. Repeated keys: 1.\n["menu","Open"]: rows 3, 4.'},
 {id:'gettext-po-source-duplicate-key-review',title:'Gettext PO duplicate key source-line review',zh:'Gettext PO 重复消息键源行核对',
  desc:'Open a local UTF-8 PO before a catalog reader can collapse repeated keys. Find repeated exact context and singular msgid pairs by msgid line number. Includes fuzzy messages; skips obsolete entries and the header. Does not compile or validate translations.',
  zhDesc:'在目录读取器折叠重复项之前，本地打开 UTF-8 PO，按源文件 msgid 行号定位完全相同的上下文和单数消息键。跳过已废弃条目和头，不编译、不验证译文。',
  evidence:[gnu+'#L1548','https://github.com/python-babel/babel/discussions/1543'],
  fields:[f('source','UTF-8 PO file contents',poExample,'area')],
  repairedFixture:poControl,discardPriorOnFile:true,offlineInvalid:{key:'source',value:'not a PO'},
  validateTextFile:poKeyReview,
  isFictionalRun({source}){return [poExample,poControl].includes(poNormalized(source).replace(/\n+$/,''));},
  run({source}){const {active,findings}=poKeyReview(source);
    return ['Active messages: '+active+'. Repeated entries: '+findings.length+'.',
      ...findings.slice(0,80).map(([first,next])=>'Repeated msgid at line '+next+'; first occurrence at line '+first+'.'),
      ...(findings.length>80?['Showing the first 80; download all positions as CSV.']:[])].join('\n');},
  reviewCsv({source}){return ['first_msgid_line,repeated_msgid_line,issue',...poKeyReview(source).findings.map(p=>p.join(',')+',repeated_context_message_key')].join('\r\n')+'\r\n';},
  expected:'Active messages: 3. Repeated entries: 1.\nRepeated msgid at line 19; first occurrence at line 6.'},
 {id:'gettext-plural-index-coverage',title:'Gettext plural translation index coverage',zh:'Gettext 复数翻译槽位覆盖核对',
  desc:'Compare copied msgstr indices and their emptiness against nplurals. Reports missing slots, empty translations and unexpected indices independently; does not evaluate a plural expression.',
  zhDesc:'根据 nplurals 核对已摘出的 msgstr 索引和非空情况，分别报告缺失、空译文和额外索引。不求值复数表达式。',evidence:[gnu+'#L6276'],
  fields:[f('nplurals','Declared nplurals (1–50)','3'),f('slots','JSON [index, translation] pairs','[[0,"one item"],[2,""],[4,"unexpected"]]','area')],
  run({nplurals,slots}){const s=strInput(nplurals,'declared nplurals'),n=Number(s),a=arr(slots,'translation slots',x=>Array.isArray(x)&&x.length===2&&nat(x[0])&&str(x[1])),m=new Map(),missing=[],empty=[],extra=[];
    if(!/^\d+$/.test(s)||n<1||n>50)throw Error('Supply a nplurals integer from 1 to 50.');
    for(const [i,x] of a){if(m.has(i))throw Error('A translation slot repeats index '+i+'.');m.set(i,x);if(i>=n)extra.push(i);}
    for(let i=0;i<n;i++)if(!m.has(i))missing.push(i);else if(!m.get(i).length)empty.push(i);
    const out=x=>x.length?x.join(', '):'none';return 'Expected indices: 0–'+(n-1)+'.\nMissing: '+out(missing)+'.\nEmpty: '+out(empty)+'.\nOut of range: '+out(extra)+'.';},
  expected:'Expected indices: 0–2.\nMissing: 1.\nEmpty: 2.\nOut of range: 4.'},
 {id:'gettext-msgfmt-default-eligibility',title:'Gettext default compilation eligibility preview',zh:'Gettext 默认编译纳入条件预览',
  desc:'Triage extracted ordinary singular PO messages before a default msgfmt build: separately label obsolete, untranslated and fuzzy rows. Does not actually compile or check formats, plural rows, or the header.',
  zhDesc:'默认 msgfmt 编译前整理已提取的普通单数 PO 消息，分列过时、空译文和疑译项。不编译或验证格式，也不处理复数及头条目。',evidence:[gnu+'#L5475'],
  fields:[f('rows','JSON [message ID, translation, fuzzy, obsolete] rows','[["save","Enregistrer",false,false],["back","Retour",true,false],["print","",false,false],["old","Ancien",false,true]]','area')],
  spaceFixture:"msgid \"\"\nmsgstr \"Content-Type: text/plain; charset=UTF-8\\n\"\n\nmsgid \"checkout\"\nmsgstr \" \"\n\n#, fuzzy\nmsgid \"cancel\"\nmsgstr \"\"\n\n#, fuzzy\nmsgid \"return\"\nmsgstr \"Back\"\n\n#~ msgid \"legacy\"\n#~ msgstr \"Old\"\n",
  quickDemos:{
    space:{rows:'[["checkout"," ",false,false],["cancel","",true,false],["return","Back",true,false],["legacy","Old",false,true]]'},
    empty:{rows:'[["checkout","",false,false],["cancel","",true,false],["return","Back",true,false],["legacy","Old",false,true]]'}
  },
  run({rows}){const a=arr(rows,'singular message rows',x=>Array.isArray(x)&&x.length===4&&str(x[0])&&x[0]!==''&&str(x[1])&&typeof x[2]==='boolean'&&typeof x[3]==='boolean'),b={eligible:[],obsolete:[],untranslated:[],fuzzy:[]};
    if(!a.length)throw Error('Add at least one ordinary singular message.');
    const blank=[];
    for(const [i,[id,s,f,o]] of a.entries()){
      const status=o?'obsolete':!s?'untranslated':f?'fuzzy':'eligible';
      b[status].push(id);
      if(status==='eligible'&&!s.trim())blank.push(i+1);
    }
    return Object.entries(b).map(([k,v])=>k[0].toUpperCase()+k.slice(1)+' ('+v.length+'): '+q(v)+'.').join('\n')+
      (blank.length?'\nReview: whitespace-only eligible translations ('+blank.length+'). Input rows: '+blank.join(', ')+'.':'');},
  expected:'Eligible (1): "save".\nObsolete (1): "old".\nUntranslated (1): "print".\nFuzzy (1): "back".'},
];
})();
