(() => {
'use strict';
const id='odoo-external-id-model-scope-review';
const headers={links:'expected_model\texternal_id',registry:'external_id\tmodel'};
const fixture={
 links:headers.links+'\nproduct.product\t__export__.product_variant_01\nproduct.product\t__export__.template_01\nproduct.template\tx_migration.template_01\nproduct.product\t__export__.ambiguous_01\nproduct.product\t\nproduct.product\ttemplate_01',
 registry:headers.registry+'\n__export__.template_01\tproduct.template\n__export__.product_variant_01\tproduct.product\n__export__.ambiguous_01\tproduct.product\n__export__.ambiguous_01\tproduct.template',
};
const labels={links:'References',registry:'Registry'};
const norm=raw=>String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'');
const model=s=>/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/.test(s);
const xmlid=s=>/^[A-Za-z0-9_][A-Za-z0-9_-]*\.[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(s);
function parse(key,raw){
 const text=norm(raw),label=labels[key],isRegistry=key==='registry';
 if(text.length>160000)throw Error(label+': limit input to 160,000 characters.');
 const lines=text.split('\n');
 if(lines[0]!==headers[key]||lines.length>1001||(!isRegistry&&lines.length<2))throw Error(label+': use the exact two-column header and at most 1,000 data rows; References needs at least one row.');
 return lines.slice(1).map((row,i)=>{
  const cols=row.split('\t'),[expected,external]=isRegistry?[cols[1],cols[0]]:cols,n=i+2;
  if(cols.length!==2||!model(expected)||expected.length>120||
    external.length>240||external!==external.trim()||/[\s\x00-\x1f\x7f]/.test(external)||
    (isRegistry&&!xmlid(external)))
   throw Error(label+' line '+n+': use a technical model name and '+(isRegistry?'a qualified external ID.':'an exact, unpadded optional external ID.'));
  return {n,expected,external};
 });
}
function runModelScope(input){
 const links=parse('links',input.links),rows=parse('registry',input.registry),ids=new Map(),suffixes=new Set(),issues=[];
 let agrees=0;
 for(const r of rows){
  if(!ids.has(r.external))ids.set(r.external,[]);
  ids.get(r.external).push(r);
  suffixes.add(r.external.slice(r.external.indexOf('.')+1));
 }
 for(const wanted of links){
  const exact=ids.get(wanted.external);
  const code=!wanted.external?'REFERENCE_NOT_SUPPLIED':!xmlid(wanted.external)?'NOT_QUALIFIED_EXTERNAL_ID':
   !exact?(suffixes.has(wanted.external.slice(wanted.external.indexOf('.')+1))?'EXACT_ID_ABSENT_SUFFIX_SEEN':'EXACT_ID_NOT_SEEN'):
   exact.length>1?'REGISTRY_ID_AMBIGUOUS':exact[0].expected!==wanted.expected?'MODEL_DIFFERS':'';
  if(code)issues.push([wanted.n,exact?.length===1?exact[0].n:'',code]);else agrees++;
 }
 const text=[`References: ${links.length}; exact ID and model agree: ${agrees}; review: ${issues.length}; registry rows: ${rows.length}.`,
  ...issues.map(([line,registry,code])=>'References line '+line+(registry?' / registry line '+registry:'')+': '+code+'.'),
  'Checks the supplied registry for the target database only. Missing references and a shared suffix do not prove a record is missing or interchangeable. No Odoo import was run.'].join('\n');
 return {text,issues,links,ids};
}
// Index each source row at most once, even when 1,000 references share one ID.
function sourcePositions(input){
 const {text,issues,links,ids}=runModelScope(input);
 const positions=[],seen=new Set(),starts={};
 for(const field of ['links','registry']){
  const value=input[field].replace(/\r\n/g,'\n');
  const offsets=[0];
  for(let i=0;i<value.length;i++)if(value[i]==='\n')offsets.push(i+1);
  offsets.push(value.length+1);
  starts[field]=offsets;
 }
 function add(field,line,label){
  positions.push({field,line,label,from:starts[field][line-1],to:starts[field][line]-1});
 }
 for(const [line,,code] of issues){
  add('links',line,'Reference '+line+' · '+code);
  const id=links[line-2].external;
  if(seen.has(id))continue;
  seen.add(id);
  for(const row of ids.get(id)||[])add('registry',row.n,'Registry '+row.n+' · exact ID for reference '+line);
 }
 return {text,positions,summary:issues.length?'Registry matches are listed once, after the first flagged reference for that exact ID. Matching a suffix alone does not select a registry row.':''};
}
globalThis.KitPack=[{
 id,title:'Odoo External ID and target model review',zh:'Odoo External ID 与目标模型核对',
 desc:'Compare a local External ID snapshot with relation references. Flag a product template ID used as a variant, ambiguous registry rows, and namespace mismatches.',
 zhDesc:'用本地 External ID 快照复核关系引用，找出产品模板误作变体、注册表歧义和命名空间不匹配。',
 evidence:['https://github.com/odoo/documentation/blob/19.0/content/applications/essentials/export_import_data.rst','https://github.com/caihua996/vendor-id-bridge-beta/issues/1','https://github.com/odoo/odoo/issues/27016'],
 fields:[['links','Import references and expected models',fixture.links,'area'],['registry','Target database External IDs and models',fixture.registry,'area']],
 validateTsvFile:parse,runWithLocalPositions:sourcePositions,
 isFictionalRun:input=>Object.entries(fixture).some(([k,v])=>norm(input[k])===v),
 run:input=>runModelScope(input).text,
 reviewCsv:input=>['references_line,registry_line,issue_code',...runModelScope(input).issues.map(row=>row.join(','))].join('\r\n')+'\r\n',
 expected:'References: 6; exact ID and model agree: 1; review: 5; registry rows: 4.\nReferences line 3 / registry line 2: MODEL_DIFFERS.\nReferences line 4: EXACT_ID_ABSENT_SUFFIX_SEEN.\nReferences line 5: REGISTRY_ID_AMBIGUOUS.\nReferences line 6: REFERENCE_NOT_SUPPLIED.\nReferences line 7: NOT_QUALIFIED_EXTERNAL_ID.\nChecks the supplied registry for the target database only. Missing references and a shared suffix do not prove a record is missing or interchangeable. No Odoo import was run.',
}];
})();
