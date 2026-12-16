(() => {
'use strict';
const v='https://www.rfc-editor.org/rfc/rfc6350.html', j='https://www.rfc-editor.org/rfc/rfc7095.html';
const f=(k,l,x,t='text')=>[k,l,x,t], str=x=>typeof x==='string',obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const label=/^[a-z0-9-]+$/i, quoted=x=>JSON.stringify(x);
function text(raw){const s=String(raw??'');if(!s.length||s.length>50000||/[\uD800-\uDFFF]/u.test(s))throw Error('Enter 1 to 50,000 characters of complete Unicode text.');return s;}
function json(raw,test,name,limit=1000){
 let a;try{a=JSON.parse(text(raw));}catch(_){throw Error('Use valid JSON for '+name+'.');}
 if(!Array.isArray(a)||a.length>limit||!a.every(test))throw Error('Invalid '+name+' array.');return a;
}
const lines=a=>a.join('\n');
const issues=a=>'Findings: '+a.length+'.'+(a.length?'\n'+lines(a):'');
const bounded=(s,min,max)=>/^\d+$/.test(s)&&Number(s)>=min&&Number(s)<=max;
const pref=x=>x===null||(str(x)||Number.isInteger(x))&&/^\d{1,3}$/.test(String(x))&&bounded(String(x),1,100)&&(String(x).length<3||String(x)==='100');
const absentOrText=x=>x===null||str(x);
function validNamePart(x){return /^[a-z0-9-]+$/i.test(x);}
// Read one card only. Never traverse nested entities or look up references.
function cardRows(raw,listAllowed){
 let input;
 try{input=JSON.parse(text(raw));}catch{throw Error('Use valid JSON for one card (up to 50,000 characters).');}
 const entity=obj(input);
 if(entity){
   if(!Object.hasOwn(input,'vcardArray')||(Object.hasOwn(input,'objectClassName')&&input.objectClassName!=='entity'))
     throw Error('Select one RDAP entity with a direct vcardArray. Nested entities are not searched.');
   input=input.vcardArray;
 }
 if(!Array.isArray(input))throw Error('Expected a jCard array.');
 if(entity||!listAllowed||input[0]==='vcard'){
   if(input.length!==2||input[0]!=='vcard'||!Array.isArray(input[1]))throw Error('Use one ["vcard", [properties]] envelope.');
   input=input[1];
 }
 if(input.length>1000||!input.every(p=>Array.isArray(p)&&p.length>=4&&str(p[0])))
   throw Error('Use up to 1,000 jCard property rows with a name, parameters, type and value.');
 return input;
}
const sampleVersion=['version',{},'text','4.0'],sampleName=['fn',{},'text','Pat Example'];
const cardExample=rows=>JSON.stringify({objectClassName:'entity',vcardArray:['vcard',rows]});
const groupExample=key=>({rows:cardExample([sampleVersion,sampleName,['tel',{[key]:'work'},'uri','tel:+1-555-0100']])});
function physicalLines(data){const a=text(data).replace(/\r\n/g,'\n').split('\n');if(a.at(-1)==='')a.pop();
   if(a.length>1000||a.some(s=>s.includes('\r')))throw Error('Use up to 1,000 LF or CRLF physical lines.');
   let ambiguous=false;
   const e=new TextEncoder(),logical=[],out=[];
   a.forEach((s,i)=>{const n=e.encode(s).length;if(n>75)out.push('Physical line '+(i+1)+': '+n+' octets exceeds 75.');
    if(/^[ \t]/.test(s)){if(!logical.length||s.length===1){ambiguous=true;out.push('Physical line '+(i+1)+': blank or orphan continuation.');}else logical[logical.length-1]+=s.slice(1);}
    else if(!s){ambiguous=true;out.push('Physical line '+(i+1)+': empty physical line.');}else logical.push(s);
   });
   return {a,logical,out,ambiguous};
}
const memberCases={
 mixedMembers:{count:'',kind:'',card:'BEGIN:VCARD\nVERSION:4.0\nFN:Example\nKIND:group\nMEMBER:mailto:team@example.org\nMEMBER:urn:uuid:bcad3471-bf5f-4d89-89a7-e09c49b14303\nEND:VCARD'},
 extensionMembers:{count:'',kind:'',card:'BEGIN:VCARD\nVERSION:4.0\nFN:Example\nX-ADDRESSBOOKSERVER-KIND:group\nX-ADDRESSBOOKSERVER-MEMBER:urn:uuid:bcad3471-bf5f-4d89-89a7-e09c49b14303\nEND:VCARD'},
 missingKind:{count:'',kind:'',card:'BEGIN:VCARD\nVERSION:4.0\nFN:Example\nMEMBER:mailto:a@example.org\nEND:VCARD'},
 foldedGroup:{count:'',kind:'',card:'BEGIN:VCARD\nVERSION:4.0\nFN:Example\nKIND:group\nitem1.MEMB\n ER:mailto:a@example.org\nNOTE:MEMBER is not a property here\nEND:VCARD'}
};
function memberSummary(card){
 const {logical,ambiguous}=physicalLines(card);
 if(ambiguous||!/^BEGIN:VCARD$/i.test(logical[0])||!/^VERSION:4\.0$/i.test(logical[1])||!/^END:VCARD$/i.test(logical.at(-1)))
  throw Error('Paste one vCard starting with BEGIN:VCARD and VERSION:4.0 and ending with END:VCARD, without blank lines.');
 let count=0,kind,extensionKinds=0,extensionGroups=0;
 const standard=[0,0,0],extensions=[0,0,0];
 for(const row of logical.slice(2,-1)){
  const match=/^(?:[a-z0-9-]+\.)?([a-z0-9-]+)(?=[:;])/i.exec(row);
  if(!match)throw Error('Check the property name or line folding.');
  const key=match[1].toLowerCase();
  if(['begin','end','version'].includes(key))throw Error('Use just one card with one VERSION line.');
  let i=match[0].length,inQuotes=false;
  for(;i<row.length;i++){
   if(row[i]==='"')inQuotes=!inQuotes;
   if(!inQuotes&&row[i]===':')break;
  }
  if(i===row.length)throw Error('Missing property colon or unclosed parameter quote.');
  if(key==='kind'){
   if(kind!==undefined)throw Error('Use only one KIND property.');
   kind=row.slice(i+1);
   if(!label.test(kind))throw Error('Expected a single nonempty KIND token.');
  }
  const value=row.slice(i+1);
  if(key==='x-addressbookserver-kind'){
   extensionKinds++;
   if(/^group$/i.test(value))extensionGroups++;
  }
  if(key==='member'||key==='x-addressbookserver-member'){
   if(key==='member')count++;
   const bucket=key==='member'?standard:extensions;
   bucket[/^mailto:/i.test(value)?0:/^urn:uuid:/i.test(value)?1:2]++;
  }
 }
 const describe=([mail,uuid,other])=>'mailto: '+mail+'; urn:uuid: '+uuid+'; other or empty: '+other+'.';
 const extra=extensions.reduce((a,b)=>a+b,0);
 const notes=[];
 if(count)notes.push('Standard MEMBER prefixes — '+describe(standard));
 if(extensionKinds||extra){
  notes.push('X-ADDRESSBOOKSERVER-KIND properties: '+extensionKinds+' (group: '+extensionGroups+').',
   'X-ADDRESSBOOKSERVER-MEMBER properties: '+extra+'. '+describe(extensions),
   'Extensions do not change the standard KIND or MEMBER count. Check importer support before assuming an empty group.');
 }
 if(count||extra)notes.push('Counts are property occurrences, not distinct people or verified addresses.');
 return {count,kind,notes};
}
const nameCases={
 foldedName:{format:'property',data:'item1.N;LANGUAGE=en:Public\\,\n  Jr.;Jane,Jean;;Dr.;PhD'},
 splitName:{format:'property',data:'item1.N;LANGUAGE=en:Public,\n  Jr.;Jane,Jean;;Dr.;PhD'}
};
function nameValue(data,format){
 if(format==='value'){
  const value=text(data);
  if(/[\r\n]/.test(value))throw Error('For folded lines choose Complete N property. Otherwise paste one unfolded N value.');
  return value;
 }
 if(format!=='property')throw Error('Choose a name input format.');
 const {logical,ambiguous}=physicalLines(data);
 if(ambiguous||logical.length!==1)throw Error('Use only one N property, with a space or tab at the start of each continuation. Do not paste a whole contact.');
 const line=logical[0];
 const prefix=/^(?:[a-z0-9-]+\.)?N(?=[:;])/i.exec(line);
 if(!prefix)throw Error('Expected N: or a grouped N property, not FN or a whole card.');
 let at=prefix[0].length;
 const seen=new Set();
 while(line[at]===';'){
  const param=/^;(LANGUAGE|ALTID|VALUE|SORT-AS)=/i.exec(line.slice(at));
  if(!param)throw Error('Use LANGUAGE, ALTID, SORT-AS or VALUE=text only. For other parameters paste the unfolded value alone.');
  const key=param[1].toUpperCase();
  at+=param[0].length;
  const token=/"[^"\r\n]*"|[^:;,"\s]*/y;
  let value;
  do{
   token.lastIndex=at;
   const part=token.exec(line)[0];
   if(!part&&key!=='SORT-AS')throw Error('Expected a parameter value.');
   value=part.replace(/^"|"$/g,'');
   at+=part.length;
   if(key!=='SORT-AS'||line[at]!==',')break;
   at++;
  }while(at<=line.length);
  if(seen.has(key)||key==='VALUE'&&value.toLowerCase()!=='text')
   throw Error('Use each supported parameter once and only text values.');
  seen.add(key);
 }
 if(line[at]!==':')throw Error('Expected a colon before the structured name.');
 return line.slice(at+1);
}
globalThis.KitPack=[
 {id:'vcard-folded-line-octet-readback',title:'vCard folded line octet readback',zh:'vCard 折行字节数与展开核对',
  desc:'Review the 75-octet physical width recommendation and unfold copies of valid UTF-8 text lines. Input in a textarea cannot attest the transport’s original CRLF bytes or detect broken raw byte sequences.',zhDesc:'核对已复制有效 UTF-8 文本的 75 字节建议并展开续行。文本框不能证明传输原始 CRLF，也不会检查原始损坏字节。',evidence:[v+'#section-3.2'],
  fields:[f('data','Physical lines pasted from a vCard','NOTE:Café contact\n  notes\nFN:Pat Example','area')],
  refold(data){
   const {logical,ambiguous}=physicalLines(data);
   if(ambiguous)throw Error('Fix empty lines and blank or orphan continuations before exporting.');
   const output=[];
   for(const line of logical){
    let chunk='',width=0;
    for(const c of line){
     const cp=c.codePointAt(0),bytes=cp<128?1:cp<2048?2:cp<65536?3:4;
     if(width+bytes>75){output.push(chunk);chunk=' ';width=1;}
     chunk+=c;width+=bytes;
    }
    output.push(chunk);
   }
   return output.join('\r\n')+'\r\n';
  },
  run({data}){const {a,logical,out}=physicalLines(data);
   return 'Physical lines: '+a.length+'; logical lines: '+logical.length+'.\n'+issues(out)+'\nUnfolded lines (JSON): '+quoted(logical);},
  expected:'Physical lines: 3; logical lines: 2.\nFindings: 0.\nUnfolded lines (JSON): ["NOTE:Café contact notes","FN:Pat Example"]'},
 {id:'vcard-structured-name-component-readback',title:'vCard structured name component readback',zh:'vCard N 姓名结构及转义读取',
  desc:'Read five name components from a vCard 4.0 N value or one folded N property. Preserve escaped punctuation, lists and empty fields. Not a full contact importer.',zhDesc:'从 vCard 4.0 N 值或一条折行的 N 属性读取五个姓名组件，保留转义标点、多值及空字段。不导入整张名片。',evidence:[v+'#section-3.4',v+'#section-6.2.2'],
  fields:[f('format','Name input format','value'),f('data','N property value or complete N property','Public\\, Jr.;Jane,Jean;;Dr.;PhD','area')],
  quickDemos:nameCases,
  isFictionalRun({data,format}){return Object.values(nameCases).some(d=>format===d.format&&String(data).replace(/\r\n/g,'\n')===d.data);},
  run({data,format='value'}){const s=nameValue(data,format);
   const a=[[]];let u='';for(let i=0;i<s.length;i++){const c=s[i];
    if(c==='\\'){const x=s[++i];if(!['\\',',',';','n','N'].includes(x))throw Error('Unsupported or incomplete vCard text escape.');u+=x==='n'||x==='N'?'\n':x;}
    else if(c===','||c===';'){a.at(-1).push(u);u='';if(c===';')a.push([]);}
    else u+=c;
   }
   a.at(-1).push(u);if(a.length!==5)throw Error('Expected five name components separated by unescaped semicolons.');
   return lines(a.map((x,i)=>['Family','Given','Additional','Prefix','Suffix'][i]+': '+quoted(x)));},
  expected:'Family: ["Public, Jr."]\nGiven: ["Jane","Jean"]\nAdditional: [""]\nPrefix: ["Dr."]\nSuffix: ["PhD"]'},
 {id:'vcard-property-pref-ranking-review',title:'vCard property preference ranking review',zh:'vCard 同类属性 PREF 偏好排序',
  desc:'Rank instances of a single property in one vCard by PREF. Lower explicit values rank first; omitted values have their own least-preferred group. Equal preferences stay tied.',zhDesc:'对同一张 vCard 中同一属性的实例按 PREF 排序，显式值越小越优先，省略值单列最后，同值并列。',evidence:[v+'#section-5.3'],
  fields:[f('rows','JSON [instance label, PREF or null] pairs','[["desk",10],["mobile",1],["old",null],["other",100],["backup",10]]','area')],
  run({rows}){const a=json(rows,x=>Array.isArray(x)&&x.length===2&&str(x[0])&&x[0]&&pref(x[1]),'PREF declarations'),groups=new Map();
   if(!a.length)throw Error('Supply at least one instance of the same property.');
   for(const [l,p] of a){const k=p===null?101:Number(p);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(l);}
   return lines([...groups.keys()].sort((a,b)=>a-b).map(k=>(k===101?'PREF omitted':'PREF '+k)+': '+quoted(groups.get(k))));},
  expected:'PREF 1: ["mobile"]\nPREF 10: ["desk","backup"]\nPREF 100: ["other"]\nPREF omitted: ["old"]'},
 {id:'vcard-kind-member-rule-review',title:'vCard KIND and MEMBER rule review',zh:'vCard KIND 与 MEMBER 约束核对',
  desc:'Review whether MEMBER declarations are allowed for the copied KIND and count. A group may contain no MEMBER rows. Does not inspect member identities or follow URI references.',zhDesc:'按摘出的 KIND 和数量判断是否允许 MEMBER 声明；群组可以没有 MEMBER。不检查成员数据或跟随 URI。',evidence:[v+'#section-6.1.4',v+'#section-6.6.5'],
  fields:[f('card','Optional: one vCard 4.0 (overrides both fields below)','','area'),f('count','Number of MEMBER properties','2'),f('kind','Declared KIND (blank for default)','org')],
  quickDemos:memberCases,
  isFictionalRun({card,count,kind}){return card?Object.values(memberCases).some(x=>x.card===card.replace(/\r\n/g,'\n')):String(count)==='2'&&kind==='org';},
  run({count,kind,card}){let notes=[];if(card)({count,kind,notes}=memberSummary(card));const s=text(count).trim();if(!bounded(s,0,1000000))throw Error('Use a nonnegative MEMBER count up to 1,000,000.');
   const k=String(kind??'').trim().toLowerCase()||'individual',n=Number(s);if(!label.test(k))throw Error('Use one KIND token.');
   return 'Effective KIND: '+k+'. MEMBER properties: '+n+'.\n'+(k==='group'?'MEMBER is allowed, not required.':n?'Finding: MEMBER is allowed only for KIND group.':'No MEMBER restriction triggered.')+(notes.length?'\n'+notes.join('\n'):'');},
  expected:'Effective KIND: org. MEMBER properties: 2.\nFinding: MEMBER is allowed only for KIND group.'},
 {id:'vcard-altid-logical-cardinality-review',title:'vCard ALTID logical cardinality review',zh:'vCard ALTID 备选属性基数核对',
  desc:'Count logical instances of one named property after grouping exact ALTID values. Applies a supplied min/max count. Rows without ALTID each count separately; does not infer property limits.',zhDesc:'按精确 ALTID 对同名属性分组计数，并与给定最小、最大基数比较。未填 ALTID 各计一条，不推断属性自身的限制。',evidence:[v+'#section-5.4'],
  fields:[f('rows','JSON array of ALTID strings or null for one property','["1","1",null]'),f('min','Minimum logical instances','0'),f('max','Maximum logical instances','1')],
  run({rows,min,max}){const a=json(rows,absentOrText,'ALTID'),lo=String(min??''),hi=String(max??'');
   if(!bounded(lo,0,1000)||!bounded(hi,0,1000)||Number(lo)>Number(hi))throw Error('Provide ordered min/max counts from 0 to 1,000.');
   const byId=new Set(a.filter(x=>x!==null)),single=a.filter(x=>x===null).length,n=byId.size+single;
   return 'Physical instances: '+a.length+'. Logical instances: '+n+' ('+byId.size+' ALTID groups, '+single+' ungrouped).\n'+(n<Number(lo)||n>Number(hi)?'Outside':'Within')+' supplied range '+Number(lo)+'–'+Number(hi)+'.';},
  expected:'Physical instances: 3. Logical instances: 2 (1 ALTID groups, 1 ungrouped).\nOutside supplied range 0–1.'},
 {id:'vcard-pid-source-map-coverage-review',title:'vCard PID source map coverage review',zh:'vCard PID 来源映射覆盖核对',
  desc:'Cross-check copied PID tokens against the numeric identifiers in one vCard’s CLIENTPIDMAP. Reports unmapped compound PIDs and repeated source identifiers. Does not resolve URIs or compare across cards.',zhDesc:'核对一张名片中摘出的 PID 与 CLIENTPIDMAP 数字标识，报告未映射的复合 PID 及重复来源 ID。不解析 URI 或跨名片比较。',evidence:[v+'#section-5.5',v+'#section-6.7.7'],
  fields:[f('pids','JSON array of PID strings','["3.1","4.2","5"]'),f('maps','JSON list of CLIENTPIDMAP source ID strings','["1"]')],
  run({pids,maps}){const id=x=>str(x)&&/^\d{1,18}$/.test(x)&&BigInt(x)>0n,a=json(pids,x=>str(x)&&x.split('.').length<=2&&x.split('.').every(id),'PID'),b=json(maps,id,'source IDs'),known=new Set(),out=[];
   for(const x of b){const n=BigInt(x);if(known.has(n))out.push('Repeated CLIENTPIDMAP source ID: '+n+'.');known.add(n);}
   for(const p of a){const [,x]=p.split('.');if(x&&!known.has(BigInt(x)))out.push('Unmapped PID '+p+': source '+BigInt(x)+'.');}
   return 'PIDs checked: '+a.length+'. Distinct supplied source IDs: '+known.size+'.\n'+issues(out);},
  expected:'PIDs checked: 3. Distinct supplied source IDs: 1.\nFindings: 1.\nUnmapped PID 4.2: source 2.'},
 {id:'jcard-property-group-placement-review',title:'jCard property group placement review',zh:'jCard 属性分组位置核对',
  desc:'Audit copied jCard property arrays for vCard-style name prefixes and invalid group parameter shapes. Shows a corrective name placement without converting a whole contact.',zhDesc:'检查 jCard 属性数组是否误用了 vCard 风格分组前缀，或 group 参数形态不对。展示正确放置位置，不转换整张名片。',evidence:[j+'#section-3.3.1.2.1'],
  fields:[f('rows','Property list, complete jCard or one RDAP entity (JSON)','[["item1.tel",{},"uri","tel:+1-555-0100"],["email",{"group":["work"]},"text","pat@example.invalid"]]','area')],
  quickDemos:{capital:groupExample("Group"),lower:groupExample("group")},
  isFictionalRun({rows}){return Object.values(this.quickDemos).some(d=>d.rows===rows);},
  run({rows}){const a=cardRows(rows,true),out=[];
   if(!a.every(p=>obj(p[1])&&str(p[2])))throw Error('Each property needs a parameter object and a string type.');
   if(!a.length)throw Error('Supply at least one jCard property.');
   a.forEach(([n,p],i)=>{const r='Property '+(i+1)+': ',bits=n.split('.'),groups=Object.keys(p).filter(k=>k.toLowerCase()==='group');
    if(bits.length>1){const [g,name]=bits;
     if(bits.length===2&&validNamePart(g)&&validNamePart(name)&&!groups.length)out.push(r+'use name '+quoted(name.toLowerCase())+' with group parameter '+quoted(g.toLowerCase())+'.');
     else out.push(r+'group prefixes do not belong in the jCard property name.');
    }
    if(Object.hasOwn(p,'group')&&!str(p.group))out.push(r+'group must be one string, not an array or object.');
    if(groups.length>1)out.push(r+'multiple spellings of group; resolve the conflict before renaming.');
    if(groups.some(k=>k!=='group'))out.push(r+'the group parameter name must be lowercase.');
   });return issues(out);},
  expected:'Findings: 2.\nProperty 1: use name "tel" with group parameter "item1".\nProperty 2: group must be one string, not an array or object.'},
 {id:'jcard-version-first-property-review',title:'jCard version-first envelope review',zh:'jCard 版本首属性与封装核对',
  desc:'Check one jCard envelope for a first version property, exactly one version row, and the vCard 4.0 JSON version shape. Not a validator for the rest of the contact.',zhDesc:'核对单个 jCard 封装是否以版本属性开头、版本唯一且 vCard 4.0 的 JSON 版本行格式正确；不验证其他字段。',evidence:[j+'#section-3.2',j+'#section-3.3.1.1'],
  fields:[f('data','Complete jCard or one RDAP entity (JSON)','["vcard",[["fn",{},"text","Pat Example"],["version",{},"text","4.0"]]]','area')],
  quickDemos:{late:{data:cardExample([sampleName,sampleVersion])},duplicate:{data:cardExample([sampleVersion,sampleName,sampleVersion])},first:{data:cardExample([sampleVersion,sampleName])}},
  isFictionalRun({data}){return Object.values(this.quickDemos).some(d=>d.data===data);},
  run({data}){const b=cardRows(data,false),count=b.filter(p=>p[0].toLowerCase()==='version'),out=[];
   if(b[0]?.[0]!=='version')out.push('The first property must be lowercase version.');
   if(count.length!==1)out.push('Expected exactly one version property; found '+count.length+'.');
   for(const p of count)if(p.length!==4||p[0]!=='version'||!obj(p[1])||Object.keys(p[1]).length||p[2]!=='text'||p[3]!=='4.0')out.push('Use ["version",{},"text","4.0"] for vCard 4.0.');
   return 'Property rows: '+b.length+'.\n'+issues(out);},
  expected:'Property rows: 2.\nFindings: 1.\nThe first property must be lowercase version.'},
];
})();
