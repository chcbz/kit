(() => {
'use strict';
const pack=[];
function csvRecords(raw){
 const s=String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 if(!s.length||s.length>160000)throw Error('Paste a CSV within 160,000 characters.');
 const rows=[];let fields=[],value='',quoted=false,closed=false;
 const cell=()=>{fields.push(value);value='';closed=false;};
 const row=()=>{cell();if(fields.some(x=>x.trim())||fields.length>1)rows.push(fields);fields=[];};
 for(let i=0;i<s.length;i++){
   const c=s[i];
   if(quoted){if(c==='"'){if(s[i+1]==='"'){value+='"';i++;}else{quoted=false;closed=true;}}else value+=c;continue;}
   if(c===',')cell();
   else if(c==='\n')row();
   else if(c==='"'){if(closed||value)throw Error('Unexpected quote in CSV.');quoted=true;}
   else{if(closed)throw Error('Unexpected text after a quoted CSV field.');value+=c;}
 }
 if(quoted)throw Error('Unclosed CSV quote.');
 row();
 return rows;
}
function table(raw,header,preserveValues=false){
 const rows=csvRecords(raw),columns=header.split(',');
 const actual=rows.shift();
 if(!actual||actual.length!==columns.length||actual.some((v,i)=>v.trim()!==columns[i]))throw Error('Expected exact header: '+header);
 if(!rows.length||rows.length>2000)throw Error('Provide 1–2,000 data records.');
 return rows.map((record,index)=>{
   if(record.length!==columns.length)throw Error('Expected '+columns.length+' column(s) at data record '+(index+1)+'.');
   return record.map((value,column)=>column&&!preserveValues?value.trim():value);
 });
}
function csv(id,title,zh,desc,zhDesc,header,sample,run,expected){
 pack.push({id,title,zh,desc:desc+' Exact CSV header; up to 2,000 data records.',zhDesc:zhDesc+' 表头须与示例一致，最多 2,000 条记录。',
   fields:[['csv','CSV: '+header,header+'\n'+sample,'area']],inputCsvHeader:header,offlineInvalid:{key:'csv',value:'wrong header'},
   run:({csv:raw})=>run(table(raw,header)),expected});
}
const merchantPriceBatchHeader='variant_id,feed_price,landing_price,checkout_price';
const validId=id=>Boolean(id)&&id===id.trim()&&!/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(id);
function merchantBatchPrice(s){
 const m=/^(\d{1,14})(?:\.(\d{1,2}))?[ \t]+([A-Z]{3})$/i.exec(s);
 return m?[BigInt(m[1])*100n+BigInt((m[2]||'').padEnd(2,'0')),m[3].toUpperCase()]:null;
}
const merchantBatchMessage={
 invalid_variant_id:'use a nonblank, unpadded variant ID on one line',
 duplicate_variant_id:'duplicate variant ID; this row was not compared',
 missing_feed_price:'feed price not supplied',
 not_checked:'not checked',
 invalid_price:'use an amount (up to two decimals) and currency',
 currency_mismatch:'currency differs from the feed; amounts not compared',
 above_feed:'above the feed price',
 below_feed:'below the feed price'
};
function merchantBatchFindings(rows){
 const findings=[],ids=new Map();
 for(const [id] of rows)if(validId(id))ids.set(id,(ids.get(id)||0)+1);
 for(const [index,[id,feed,landing,checkout]] of rows.entries()){
   const add=(field,issue)=>findings.push([index+1,field,issue]);
   if(!validId(id)){add('variant_id','invalid_variant_id');continue}
   if(ids.get(id)!==1){add('variant_id','duplicate_variant_id');continue}
   if(!feed){add('feed_price','missing_feed_price');continue}
   const a=merchantBatchPrice(feed);
   if(!a){add('feed_price','invalid_price');continue}
   for(const [key,value] of [['landing_price',landing],['checkout_price',checkout]]){
     if(!value){add(key,'not_checked');continue}
     const b=merchantBatchPrice(value);
     if(!b){add(key,'invalid_price');continue}
     if(a[1]!==b[1])add(key,'currency_mismatch');
     else if(a[0]!==b[0])add(key,b[0]>a[0]?'above_feed':'below_feed');
   }
 }
 return findings;
}
csv('merchant-variant-price-batch-review','Merchant variant price batch review','Merchant 商品变体批量比价',
 'Check captured feed, landing and checkout prices for one intended market, timestamp and comparable quantity and tax basis. Blank price observations and duplicate IDs stay unresolved. Results omit product IDs, prices and currencies.',
 '对同一市场、观察时点、数量及税费口径下的 Feed、落地页和结账价做批量复核。缺失观察与重复 ID 保持未核对；结果不含 ID、价格或币种。',
 merchantPriceBatchHeader,'V001,25.00 USD,25.00 USD,30.00 USD\nV002,14.99 USD,14.99 USD,\nV003,12.50 USD,12.50 USD,12.50 USD',rows=>{
 const findings=merchantBatchFindings(rows),count=new Set(findings.map(r=>r[0])).size;
 return [rows.length+' data records. Matched at both readbacks: '+(rows.length-count)+'. Needs review: '+count+'.',
   ...findings.slice(0,80).map(([row,key,issue])=>'Data record '+row+' · '+key+': '+merchantBatchMessage[issue]+'.'),
   ...(findings.length>80?['Only the first 80 findings are shown; download the CSV for all findings.']:[])].join('\n');
},'3 data records. Matched at both readbacks: 1. Needs review: 2.\nData record 1 · checkout_price: above the feed price.\nData record 2 · checkout_price: not checked.');
pack.at(-1).reviewCsv=({csv:raw})=>['data_record,field,issue',...merchantBatchFindings(table(raw,merchantPriceBatchHeader)).map(r=>r.join(','))].join('\r\n')+'\r\n';
pack.at(-1).validateLocalCsv=raw=>table(raw,merchantPriceBatchHeader);
pack.at(-1).evidence=['https://support.google.com/merchants/answer/6324371?hl=en','https://support.google.com/merchants/answer/6324471?hl=en'];
const supplementIssues={
 invalid_id:'blank, padded or multiline identifier',
 duplicate_id:'duplicate ID in this source',
 ambiguous_primary:'more than one exact ID in the primary source',
 missing_primary:'no exact primary ID',
 case_only_candidate:'possible ASCII case difference; not matched',
 zero_padding_candidate:'possible leading-zero difference; not matched'
};
function idsFor(raw,side){
 try{return table(raw,'id');}catch(error){throw Error(side+' source: '+error.message);}
}
function supplementalReadback({primary,supplemental}){
 const a=idsFor(primary,'Primary'),b=idsFor(supplemental,'Supplemental'),findings=[];
 const exact=new Map(),targets=new Map(),cases=new Set(),digits=new Set();
 const caseKey=s=>s.replace(/[A-Z]/g,v=>v.toLowerCase());
 const zeroKey=s=>s.replace(/^0+(?=\d)/,'');
 for(const [id] of a)if(validId(id)){
   exact.set(id,(exact.get(id)||0)+1);cases.add(caseKey(id));
   if(/^\d+$/.test(id))digits.add(zeroKey(id));
 }
 for(const [id] of b)if(validId(id))targets.set(id,(targets.get(id)||0)+1);
 for(const [i,[id]] of a.entries()){
   if(!validId(id)||exact.get(id)>1)findings.push(['primary',i+1,!validId(id)?'invalid_id':'duplicate_id']);
 }
 let matched=0;
 for(const [i,[id]] of b.entries()){
   const hits=exact.get(id)||0;
   const issue=!validId(id)?'invalid_id':targets.get(id)>1?'duplicate_id':
     hits>1?'ambiguous_primary':hits===1?null:cases.has(caseKey(id))?'case_only_candidate':
     /^\d+$/.test(id)&&digits.has(zeroKey(id))?'zero_padding_candidate':'missing_primary';
   if(issue)findings.push(['supplemental',i+1,issue]);else matched++;
 }
 return {matched,size:b.length,findings};
}
pack.push({
 id:'merchant-supplemental-id-match-review',title:'Merchant supplemental feed exact ID match review',zh:'Merchant 补充 Feed 商品 ID 精确匹配',
 desc:'Compare prepared one-column ID exports from a linked primary and supplemental Merchant feed for the same scope. Keeps case and leading zeros, flags duplicates, and reports positions rather than IDs. No feed linking or upload.',
 zhDesc:'比较同一范围、已关联的主 Feed 和补充 Feed 单列 ID 表。保留大小写和前导零，报告重复及匹配异常位置，不回显 ID、关联数据源或上传。',
 evidence:['https://support.google.com/merchants/answer/6324405?hl=en','https://developers.google.com/merchant/api/guides/data-sources/overview'],
 fields:[['primary','Primary CSV (id column only)','id\n001\nABC\nDUP\nDUP','area'],['supplemental','Supplemental CSV (id column only)','id\n001\nabc\n1\nDUP\nMISSING','area']],
 offlineInvalid:{key:'supplemental',value:'wrong header'},
 validateCsvFile(key,text){idsFor(text,key==='primary'?'Primary':'Supplemental');},
 run(input){
   const {matched,size,findings}=supplementalReadback(input);
   return ['Supplemental records: '+size+'. Exact unique matches: '+matched+'. Supplemental records to review: '+(size-matched)+'.',
     ...findings.slice(0,80).map(([side,row,issue])=>(side==='primary'?'Primary':'Supplemental')+' record '+row+': '+supplementIssues[issue]+'.'),
     ...(findings.length>80?['Only the first 80 findings are shown; download the CSV for all findings.']:[])].join('\n');
 },
 reviewCsv(input){return ['source,data_record,issue',...supplementalReadback(input).findings.map(r=>r.join(','))].join('\r\n')+'\r\n';},
 expected:'Supplemental records: 5. Exact unique matches: 1. Supplemental records to review: 4.\nPrimary record 3: duplicate ID in this source.\nPrimary record 4: duplicate ID in this source.\nSupplemental record 2: possible ASCII case difference; not matched.\nSupplemental record 3: possible leading-zero difference; not matched.\nSupplemental record 4: more than one exact ID in the primary source.\nSupplemental record 5: no exact primary ID.'
});
const changeHeader='id,value';
const changeRows=(raw,side)=>{
 try{return table(raw,changeHeader,true);}catch(error){throw Error(side+' source: '+error.message);}
};
function supplementalChanges({primary,supplemental}){
 const before=changeRows(primary,'Primary'),updates=changeRows(supplemental,'Supplemental');
 const index=rows=>{
   const map=new Map();
   for(const [id,value] of rows)if(validId(id)){
     const old=map.get(id);
     map.set(id,old?{count:old.count+1,value:old.value}:{count:1,value});
   }
   return map;
 };
 const existing=index(before),incoming=index(updates);
 return updates.map(([id,value],i)=>{
   const old=existing.get(id);
   const result=!validId(id)?'invalid_id':incoming.get(id).count>1?'duplicate_supplemental_id':
     !old?'missing_primary_id':old.count>1?'ambiguous_primary_id':!value.trim()?'unresolved_blank_update':
     !old.value.trim()?'unresolved_blank_baseline':value===old.value?'unchanged_text':'different_text';
   return [i+1,result];
 });
}
const changeLabels={
 invalid_id:'invalid ID',duplicate_supplemental_id:'duplicate supplemental ID',missing_primary_id:'no exact primary ID',
 ambiguous_primary_id:'duplicate primary ID',unresolved_blank_update:'blank update; review the attribute rule',
 unresolved_blank_baseline:'blank primary value; check the baseline',unchanged_text:'same text',different_text:'different text'
};
pack.push({
 id:'merchant-supplemental-value-change-review',title:'Merchant supplemental feed value change review',zh:'Merchant 补充 Feed 属性变更复核',
 desc:'Compare one attribute at a time in two prepared id,value CSVs for the same linked source scope. Find literal text changes, blanks and non-unique IDs. No prediction of effective values, clears or account rules.',
 zhDesc:'同一数据源范围内，用两份 id,value CSV 逐个属性检查文本差异、空值和非唯一 ID。不推断生效值、清空行为或账号规则。',
 evidence:['https://support.google.com/merchants/answer/14994083?hl=en','https://developers.google.com/merchant/api/guides/data-sources/overview','https://support.google.com/merchants/answer/6324405?hl=en'],
 fields:[['primary','Primary CSV (id,value)','id,value\n001,Matte\n002,Gloss\n003,Gold','area'],['supplemental','Supplemental CSV (id,value)','id,value\n001,Satin\n002,Gloss\n003,\n004,Silver','area']],
 offlineInvalid:{key:'supplemental',value:'wrong header'},
 validateCsvFile(key,text){changeRows(text,key==='primary'?'Primary':'Supplemental');},
 run(input){
   const rows=supplementalChanges(input),same=rows.filter(r=>r[1]==='unchanged_text').length,diff=rows.filter(r=>r[1]==='different_text').length;
   return ['Supplemental records: '+rows.length+'. Same text: '+same+'. Different text: '+diff+'. Unresolved: '+(rows.length-same-diff)+'.',
     ...rows.slice(0,80).map(([row,result])=>'Supplemental record '+row+': '+changeLabels[result]+'.'),
     ...(rows.length>80?['Only the first 80 records are shown; download the CSV for all records.']:[])].join('\n');
 },
 reviewCsv(input){return ['supplemental_data_record,status',...supplementalChanges(input).map(r=>r.join(','))].join('\r\n')+'\r\n';},
 expected:'Supplemental records: 4. Same text: 1. Different text: 1. Unresolved: 2.\nSupplemental record 1: different text.\nSupplemental record 2: same text.\nSupplemental record 3: blank update; review the attribute rule.\nSupplemental record 4: no exact primary ID.'
});
const groupHeader='id,item_group_id';
function groupRows(key,text){
 if(key==='supplemental')return idsFor(text,'Supplemental');
 try{return table(text,groupHeader,true);}catch(error){throw Error('Primary source: '+error.message);}
}
function groupCoverage({primary,supplemental}){
 const a=groupRows('primary',primary),b=groupRows('supplemental',supplemental);
 const primaryIds=new Map(),suppCounts=new Map(),groups=new Map(),issues=[];
 for(const [i,[id,g]] of a.entries()){
   if(validId(id)){
     if(!primaryIds.has(id))primaryIds.set(id,[]);
     primaryIds.get(id).push(g);
   }
   if(validId(g)){
     if(!groups.has(g))groups.set(g,{first:i+1,members:[],touched:false});
     groups.get(g).members.push(id);
   }
 }
 for(const [id] of b)if(validId(id))suppCounts.set(id,(suppCounts.get(id)||0)+1);
 for(const [i,[id]] of b.entries()){
   const refs=primaryIds.get(id)||[];
   for(const g of refs)if(groups.has(g))groups.get(g).touched=true;
   const issue=!validId(id)?'invalid_supplemental_id':!refs.length?'missing_primary_id':
     refs.length>1?'ambiguous_primary_id':suppCounts.get(id)>1?'duplicate_supplemental_id':
     !validId(refs[0])?'no_valid_group_in_primary':null;
   if(issue)issues.push(['supplemental',i+1,issue,'','','']);
 }
 const coverage=[];
 for(const {first,members,touched} of groups.values()){
   if(!touched)continue;
   let matched=0,missing=0,unresolved=0;
   for(const id of members){
     if(!validId(id)||primaryIds.get(id).length!==1||suppCounts.get(id)>1)unresolved++;
     else if(suppCounts.has(id))matched++;
     else missing++;
   }
   coverage.push(['primary_group',first,unresolved?'unresolved_group':missing?'partial_group':'all_observed',matched,missing,unresolved]);
 }
 return {coverage,issues};
}
const coverageLabels={
 invalid_supplemental_id:'invalid ID',missing_primary_id:'no exact primary ID',ambiguous_primary_id:'duplicate primary ID',
 duplicate_supplemental_id:'duplicate supplemental ID',no_valid_group_in_primary:'no valid primary item group'
};
pack.push({
 id:'merchant-supplemental-variant-coverage',title:'Merchant supplemental feed variant coverage',zh:'Merchant 补充 Feed 变体组覆盖复核',
 desc:'See whether a supplemental ID list touches all or only some rows in each observed primary item group. Review partial groups when a change is meant for every variant; partial coverage is not necessarily a feed error.',
 zhDesc:'核对补充源 ID 是否覆盖主源导出中的组内全部变体。只有计划整组更新时才把部分覆盖当作待确认；不判断 Feed 错误。',
 evidence:['https://support.google.com/merchants/answer/6324507?hl=en','https://support.google.com/merchants/answer/6324405?hl=en','https://github.com/Hinten/next_erp/issues/553'],
 fields:[['primary','Primary CSV (id,item_group_id)','id,item_group_id\n001,GRP-A\n002,GRP-A\n003,GRP-B\n004,GRP-B\n005,GRP-C','area'],
   ['supplemental','Supplemental CSV (id only)','id\n001\n003\n004\nMISSING','area']],
 offlineInvalid:{key:'primary',value:'wrong header'},
 validateCsvFile(key,text){groupRows(key,text);},
 run(input){
   const {coverage,issues}=groupCoverage(input);
   const complete=coverage.filter(r=>r[2]==='all_observed').length,partial=coverage.filter(r=>r[2]==='partial_group').length;
   return ['Touched primary groups: '+coverage.length+'. All observed rows covered: '+complete+'. Partial: '+partial+'. Unresolved groups: '+(coverage.length-complete-partial)+'. Supplemental ID notes: '+issues.length+'.',
     ...coverage.slice(0,60).map(([,row,,yes,no,unknown])=>'Group starts at primary record '+row+': '+yes+' covered, '+no+' not in update, '+unknown+' unresolved.'),
     ...issues.slice(0,40).map(([,row,status])=>'Supplemental record '+row+': '+coverageLabels[status]+'.'),
     ...(coverage.length>60||issues.length>40?['Preview capped; download the CSV for all groups and notes.']:[])].join('\n');
 },
 reviewCsv(input){
   const {coverage,issues}=groupCoverage(input);
   return ['source,data_record,status,covered,not_in_update,unresolved',...[...coverage,...issues].map(r=>r.join(','))].join('\r\n')+'\r\n';
 },
 expected:'Touched primary groups: 2. All observed rows covered: 1. Partial: 1. Unresolved groups: 0. Supplemental ID notes: 1.\nGroup starts at primary record 1: 1 covered, 1 not in update, 0 unresolved.\nGroup starts at primary record 3: 2 covered, 0 not in update, 0 unresolved.\nSupplemental record 4: no exact primary ID.'
});
function sourceRows(raw){
 const rows=csvRecords(raw),headers=rows.shift();
 if(!headers||!rows.length||rows.length>2000)throw Error('Provide a header and 1–2,000 data records.');
 if(headers.length>100||headers.some(v=>!v.trim()||/[\u0000-\u001f\u007f]/u.test(v)))
   throw Error('Use 1–100 nonblank, single-line header names.');
 for(const [i,r] of rows.entries())if(r.length!==headers.length)throw Error('Wrong column count at data record '+(i+1)+'. Check the comma delimiter and quoted fields.');
 return {headers,rows};
}
function projectedMerchantCsv({csv,idColumn,carryColumn,target}){
 const {headers,rows}=sourceRows(csv);
 if(!['id','value','item_group_id'].includes(target))throw Error('Output type must be id, value or item_group_id.');
 const locate=label=>{
   if(!label.trim())throw Error('Enter the exact source column name.');
   const hits=headers.flatMap((key,i)=>key===label?[i]:[]);
   if(hits.length!==1)throw Error(hits.length?'A selected header occurs more than once. Make it unique in the source CSV.':'A selected header was not found. Copy its exact spelling, case and spacing.');
   return hits[0];
 };
 const first=locate(idColumn),cols=[first],names=['id'];
 if(target!=='id'){
   const other=locate(carryColumn);
   if(other===first)throw Error('Choose a different source column for the second field.');
   cols.push(other);names.push(target);
 }
 const selected=rows.map(r=>cols.map(i=>r[i]));
 if(target==='id'&&selected.some(([id])=>!id.trim()))throw Error('An ID is blank. Fix it before exporting ID-only CSV so the row is not silently skipped.');
 if(selected.some(r=>r.some(v=>v.includes('\u0000'))))throw Error('A selected value contains a NUL character.');
 const quote=v=>/[",\r\n]|^\s|\s$/.test(v)?'"'+v.replaceAll('"','""')+'"':v;
 const data=[names.join(','),...selected.map(row=>row.map(quote).join(','))].join('\r\n')+'\r\n';
 if(data.length>160000)throw Error('The prepared CSV exceeds 160,000 characters. Split this source into smaller review batches.');
 return {count:selected.length,blankIds:selected.filter(([id])=>!id.trim()).length,names,data};
}
pack.push({
 id:'merchant-supplemental-csv-column-mapper',title:'Merchant supplemental feed CSV column mapper',zh:'Merchant 补充 Feed 导出表选列',
 desc:'Select exact headers from a Merchant feed CSV export to prepare id, id,value, or id,item_group_id for local review. Keep leading zeros, spaces and letter case. The downloaded CSV contains the selected source values.',
 zhDesc:'从 Merchant Feed CSV 导出表按精确表头选列，生成 id、id,value 或 id,item_group_id 供本地复核。保留前导零、空格和大小写；下载含所选原始值。',
 evidence:['https://support.google.com/merchants/answer/160567?hl=en','https://support.google.com/merchants/answer/6324405?hl=en','https://www.rfc-editor.org/rfc/rfc4180'],
 fields:[['csv','Source CSV','Product code,Product Group,Color\n001,Jacket,Black\n002,Jacket,"Blue, light"\n003,Cap,Gold','area'],
   ['idColumn','ID column name (exact)','Product code','text'],['carryColumn','Second column name (leave blank for ID only)','Product Group','text'],
   ['target','Output type: id, item_group_id or value','item_group_id','text']],
 offlineInvalid:{key:'csv',value:'wrong header'},
 validateCsvFile(key,raw){sourceRows(raw);},
 fileExport:({csv,idColumn,carryColumn,target})=>projectedMerchantCsv({csv,idColumn,carryColumn,target}).data,
 run(input){
   const p=projectedMerchantCsv(input);
   return 'Output: '+p.names.join(',')+'. Data records: '+p.count+'. Blank IDs: '+p.blankIds+'. Download and open the prepared CSV in the next Kit check, not in a spreadsheet.';
 },
 expected:'Output: id,item_group_id. Data records: 3. Blank IDs: 0. Download and open the prepared CSV in the next Kit check, not in a spreadsheet.'
});
const scopeHeader='id,feed_label,content_language';
const scopeRows=(raw,side)=>{
 try{return table(raw,scopeHeader,true);}catch(error){throw Error(side+' source: '+error.message);}
};
const scopeKey=record=>JSON.stringify(record);
const scopeIssue=([id,label,lang])=>!validId(id)?'invalid_id':
 !validId(label)||!/^[A-Z0-9_-]{1,20}$/.test(label)?'invalid_feed_label':
 !validId(lang)||!/^[a-z]{2}$/.test(lang)?'invalid_language_shape':null;
function scopedFeedJoin({primary,supplemental}){
 const a=scopeRows(primary,'Primary'),b=scopeRows(supplemental,'Supplemental');
 const validPrimaryIds=new Set(),unresolvedPrimaryIds=new Set(),exact=new Map(),updates=new Map();
 const add=(map,k)=>map.set(k,(map.get(k)||0)+1);
 for(const record of a){
   if(scopeIssue(record)){
     if(validId(record[0]))unresolvedPrimaryIds.add(record[0]);
   }else{
     validPrimaryIds.add(record[0]);add(exact,scopeKey(record));
   }
 }
 for(const record of b)if(!scopeIssue(record))add(updates,scopeKey(record));
 const findings=[];
 for(const [i,record] of a.entries()){
   const issue=scopeIssue(record)||(exact.get(scopeKey(record))>1?'duplicate_scope':null);
   if(issue)findings.push(['primary',i+1,issue]);
 }
 let matched=0;
 for(const [i,record] of b.entries()){
   const key=scopeKey(record),id=record[0],hits=exact.get(key)||0;
   const issue=scopeIssue(record)||(updates.get(key)>1?'duplicate_scope':hits>1?'ambiguous_primary_scope':
     unresolvedPrimaryIds.has(id)?'unresolved_primary_scope':hits===1?null:
     validPrimaryIds.has(id)?'id_only_different_scope':'missing_primary_id');
   if(issue)findings.push(['supplemental',i+1,issue]);else matched++;
 }
 return {matched,total:b.length,findings};
}
const scopeLabels={
 invalid_id:'invalid ID',invalid_feed_label:'blank or malformed feed label',invalid_language_shape:'expected a lowercase two-letter language code',
 duplicate_scope:'duplicate ID, feed label and language in this source',ambiguous_primary_scope:'more than one exact primary scope',
 unresolved_primary_scope:'primary rows for this ID include missing or malformed scope',
 id_only_different_scope:'ID found, but only under a different feed label or language',missing_primary_id:'no exact ID in the primary CSV'
};
pack.push({
 id:'merchant-supplemental-feed-scope-review',title:'Merchant supplemental feed label and language match',zh:'Merchant 补充 Feed 标签与语言匹配',
 desc:'Before comparing values in a supplemental feed, match product ID, feed label and content language together. Find same-ID rows from a different scope, duplicates and missing scope metadata. No account lookup or update.',
 zhDesc:'以商品 ID、Feed 标签和内容语言三项匹配找出同 ID 跨范围、重复和缺少范围的记录；不连接账号或应用更新。',
 evidence:['https://developers.google.com/merchant/api/reference/rest/products_v1/accounts.productInputs','https://support.google.com/merchants/answer/14994087?hl=en','https://support.google.com/merchants/answer/6324405?hl=en'],
 fields:[['primary','Primary CSV (id,feed_label,content_language)','id,feed_label,content_language\n001,US,en\n001,CA,fr\n002,US,en','area'],
   ['supplemental','Supplemental CSV (id,feed_label,content_language)','id,feed_label,content_language\n001,CA,fr\n001,CA,en\n002,,en\n003,US,en','area']],
 offlineInvalid:{key:'primary',value:'wrong header'},
 validateCsvFile(key,raw){scopeRows(raw,key==='primary'?'Primary':'Supplemental');},
 run(input){
   const {matched,total,findings}=scopedFeedJoin(input);
   return ['Supplemental records: '+total+'. Exact unique scope matches: '+matched+'. Supplemental records to review: '+(total-matched)+'.',
     ...findings.slice(0,80).map(([side,row,issue])=>(side==='primary'?'Primary':'Supplemental')+' record '+row+': '+scopeLabels[issue]+'.'),
     ...(findings.length>80?['Only the first 80 findings are shown; download the CSV for all findings.']:[])].join('\n');
 },
 reviewCsv(input){
   const {findings}=scopedFeedJoin(input);
   return ['source,data_record,issue',...findings.map(r=>r.join(','))].join('\r\n')+'\r\n';
 },
 expected:'Supplemental records: 4. Exact unique scope matches: 1. Supplemental records to review: 3.\nSupplemental record 2: ID found, but only under a different feed label or language.\nSupplemental record 3: blank or malformed feed label.\nSupplemental record 4: no exact ID in the primary CSV.'
});
globalThis.KitPack = [ ...pack ];
})();
