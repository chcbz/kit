(() => {
'use strict';
const header='publication_key\tprimary_identifier';
const fixture=[
 header,
 'fictional-edition-A\turn:uuid:11111111-1111-4111-8111-111111111111',
 'fictional-edition-A\turn:uuid:11111111-1111-4111-8111-111111111111',
 'fictional-edition-B\turn:uuid:11111111-1111-4111-8111-111111111111',
 'fictional-edition-C\turn:uuid:22222222-2222-4222-8222-222222222222',
 'fictional-edition-C\turn:uuid:33333333-3333-4333-8333-333333333333',
].join('\n');
const norm=raw=>String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'');
function parse(raw){
 const text=norm(raw);
 if(text.length>160000)throw Error('Limit the TSV to 160,000 characters.');
 const lines=text.split('\n');
 if(lines[0]!==header||lines.length<2||lines.length>1001)
  throw Error('Use the exact two-column TSV header and 1–1,000 data rows.');
 const byId=new Map(),byBook=new Map();
 for(let n=1;n<lines.length;n++){
  const parts=lines[n].split('\t');
  if(parts.length!==2||parts.some(s=>!s||s.length>2048||s.trim()!==s||/[\u0000-\u001f\u007f]/.test(s)))
   throw Error('Line '+(n+1)+': supply both exact text values without surrounding whitespace or embedded tabs.');
  const [key,id]=parts;
  if(!byId.has(id))byId.set(id,{books:new Set(),lines:[]});
  byId.get(id).books.add(key);byId.get(id).lines.push(n+1);
  if(!byBook.has(key))byBook.set(key,{ids:new Set(),lines:[]});
  byBook.get(key).ids.add(id);byBook.get(key).lines.push(n+1);
 }
 return {byId,byBook,rows:lines.length-1};
}
function run({rows}){
 const {byId,byBook,rows:count}=parse(rows);
 const shared=[...byId.values()].filter(r=>r.books.size>1);
 const changed=[...byBook.values()].filter(r=>r.ids.size>1);
 return [`Rows: ${count}; publication keys: ${byBook.size}; shared identifier groups: ${shared.length}; keys with more than one identifier: ${changed.length}.`,
  ...shared.map(r=>`IDENTIFIER_SHARED: lines ${r.lines.join(', ')} (${r.books.size} publication keys).`),
  ...changed.map(r=>`PUBLICATION_ID_VARIATION: lines ${r.lines.join(', ')} (${r.ids.size} exact identifiers).`),
  'Only supplied rows compared. Repeated exports of one exact pair do not create a finding. Verify edition keys and the OPF reference independently.'].join('\n');
}
globalThis.KitPack=[{
 id:'epub-primary-identifier-batch-collision-review',
 title:'EPUB catalog primary identifier collision review',
 zh:'EPUB 书目主标识跨出版物冲突核对',
 desc:'Find exact primary identifiers shared by different publication keys and keys assigned more than one identifier. Reports line numbers only; no upload, ISBN normalization, or merge.',
 zhDesc:'定位不同出版物共用的主标识，以及同一个出版物的主标识变化。只输出行号，不上传、不归一化 ISBN、不合并。',
 evidence:['https://www.w3.org/TR/epub-33/#sec-opf-dcidentifier',
  'https://github.com/johnfactotum/foliate/issues/435','https://github.com/teateatea03/novel-os-community/issues/14'],
 fields:[['rows','Publication and resolved identifier TSV',fixture,'area']],
 validateTsvFile(_key,text){parse(text);},
 isFictionalRun:({rows})=>norm(rows)===fixture,
 run,
 expected:'Rows: 5; publication keys: 3; shared identifier groups: 1; keys with more than one identifier: 1.\nIDENTIFIER_SHARED: lines 2, 3, 4 (2 publication keys).\nPUBLICATION_ID_VARIATION: lines 5, 6 (2 exact identifiers).\nOnly supplied rows compared. Repeated exports of one exact pair do not create a finding. Verify edition keys and the OPF reference independently.',
}];
})();
