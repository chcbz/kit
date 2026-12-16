(() => {
'use strict';
const receiptHeader='record_key\tstatus';
const keysHeader='record_key';
const fixtures={
 submitted:keysHeader+'\n0001\n0002\n0003\n0004\n0005',
 receipt:receiptHeader+'\n0002\tcreated\n0001\tcreated\n0003\tskipped\n0004\tpending\n0006\tupdated',
 saved:keysHeader+'\n0003\n0001\n0007',
};
const saveSkipExample={
 submitted:keysHeader+'\nC-01\nC-02',
 receipt:receiptHeader+'\nC-01\tcreated\nC-02\tskipped',
 saved:keysHeader+'\nC-02\nC-01',
};
const statuses=new Set(['created','updated','skipped','rejected','pending']);
const labels={submitted:'Submitted',receipt:'Receipt',saved:'Saved'};
const norm=raw=>String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'');
const applied=status=>status==='created'||status==='updated';
function parse(raw,key){
 const name=labels[key],isReceipt=key==='receipt',text=norm(raw);
 if(text.length>160000)throw Error(name+': limit the input to 160,000 characters.');
 const rows=text.split('\n'),data=new Map();
 if(rows[0]!== (isReceipt?receiptHeader:keysHeader)||rows.length>1001||(key==='submitted'&&rows.length<2))
  throw Error(name+': use the exact header and no more than 1,000 rows; Submitted needs at least one row.');
 for(let i=1;i<rows.length;i++){
  const cols=rows[i].split('\t'),[record,status]=cols,at=name+' line '+(i+1);
  if(cols.length!==(isReceipt?2:1)||!record||record.length>512||record!==record.trim()||
     /[\x00-\x1f\x7f]/.test(record)||(isReceipt&&!statuses.has(status)))
   throw Error(at+': use an exact record key'+(isReceipt?' and a supported receipt status token':'')+'.');
  if(data.has(record))throw Error(at+': duplicate key; first seen on line '+data.get(record).line+'.');
  data.set(record,{line:i+1,status});
 }
 return data;
}
function audit(input){
 const submitted=parse(input.submitted,'submitted'),receipt=parse(input.receipt,'receipt'),saved=parse(input.saved,'saved');
 const raw=String(input.claimed??'').trim();
 if(raw&&!/^(?:0|[1-9]\d{0,5})$/.test(raw))throw Error('Enter the explicit applied banner count as a whole number, or leave it blank.');
 const out=[],findings=[];
 let pending=0,matchedApplied=0,presentApplied=0,missingApplied=0,noReceipt=0,nonApplied=0,extraReceipt=0,extraSaved=0;
 for(const [key,s] of submitted){
  const r=receipt.get(key),p=saved.get(key),spot='Submitted line '+s.line;
  if(!r){noReceipt++;findings.push([s.line,'',p?.line??'','no_receipt']);out.push(spot+': NO_RECEIPT'+(p?' (key present in saved result; action unknown)':'')+'.');continue;}
  if(applied(r.status)){
   matchedApplied++;
   if(p)presentApplied++;
   else{missingApplied++;findings.push([s.line,r.line,'','applied_key_not_seen']);out.push(spot+' / receipt line '+r.line+': APPLIED_KEY_NOT_SEEN.');}
  }else{
   if(r.status==="pending")pending++;
   nonApplied++;
   findings.push([s.line,r.line,p?.line??'',r.status]);
   out.push(spot+' / receipt line '+r.line+': '+r.status.toUpperCase()+(p?' (key present; not proof of an applied action)':'')+'.');
  }
 }
 for(const [key,r] of receipt)if(!submitted.has(key)){extraReceipt++;findings.push(['',r.line,'','outside_submitted_keys']);out.push('Receipt line '+r.line+': OUTSIDE_SUBMITTED_KEYS.');}
 for(const [key,p] of saved)if(!submitted.has(key)){extraSaved++;findings.push(['','',p.line,'outside_submitted_keys']);out.push('Saved line '+p.line+': OUTSIDE_SUBMITTED_KEYS.');}
 const covered=submitted.size-noReceipt;
 if(raw!==''){
  if(!covered)findings.unshift(['','','','banner_count_unverified']);
  else if(Number(raw)!==matchedApplied)findings.unshift(['','','','banner_count_mismatch']);
 }
 const banner=raw===''?'Banner count not supplied.':
  !receipt.size?`Banner applied: ${raw}. Not verified: no per-row receipt records were supplied.`:
  !covered?`Banner applied: ${raw}. Not verified: none of the receipt keys match this submission. Check the batch and key format.`:
  `Banner applied: ${raw}; receipt applied for submitted keys: ${matchedApplied}.`+
   (Number(raw)===matchedApplied?' Counts agree; that alone does not prove persistence.':' Counts differ; confirm scope and meaning.');
 const coverage=noReceipt||pending?
  [`Receipt coverage: ${covered}/${submitted.size} submitted keys. Unresolved: ${noReceipt+pending} (${noReceipt} missing, ${pending} pending). Check these rows before retrying.`]:[];
 // Bounds assume a single batch, fixed final statuses and at most one action per key.
 const upper=matchedApplied+noReceipt+pending;
 const range=[];
 if(upper>matchedApplied){
  range.push(`Possible final applied count: ${matchedApplied} to ${upper} (at most one action per submitted key; only unresolved rows can change).`);
  if(raw!==''){
   const needed=Number(raw)-matchedApplied;
   range.push(needed<0?'Below the confirmed count. Check batch scope and what the banner counts.':
    Number(raw)>upper?'Above the maximum even if every unresolved row applies. Check for retries or a different batch.':
    `Within range, not verified. To reach the banner total, ${needed} of ${upper-matchedApplied} unresolved rows must apply.`);
  }
 }
 const text=[`Submitted keys: ${submitted.size}; applied and present: ${presentApplied}; applied but not seen: ${missingApplied}; non-applied receipts: ${nonApplied}; no receipt: ${noReceipt}.`,
  `Out of submitted scope: ${extraReceipt} receipt rows, ${extraSaved} saved rows.`,banner,...coverage,...range,...out,
  'Presence is not proof of a write or an updated value. Check batch filters and timing before treating a missing key as a failure.'].join('\n');
 return {text,findings};
}
globalThis.KitPack=[{
 id:'csv-import-receipt-key-tieout',
 title:'CSV import receipt: applied count vs saved record keys',
 zh:'CSV 导入回执：成功计数与已保存记录键核对',
 desc:'Compare submitted keys, per-row receipts and a saved result. Flag applied keys not seen, unknown outcomes and out-of-scope rows without showing private keys.',
 zhDesc:'离线比对提交键、逐行回执与已保存结果，定位报成功但未读到、无回执或范围外的记录，不回显原始键。',
 evidence:['https://github.com/Expensify/App/issues/107327','https://github.com/Leantime/leantime/issues/4124',
  'https://github.com/engagingnewsproject/misinfo-dashboard/issues/75'],
 fields:[['submitted','Submitted record keys',fixtures.submitted,'area'],
  ['receipt','Saved per-row receipt',fixtures.receipt,'area'],['saved','Keys from saved results',fixtures.saved,'area'],
  ['claimed','Optional applied count from the banner','4','text']],
 quickDemos:{
  matches:{...fixtures,claimed:'2'},possible:{...fixtures,claimed:'3'},exceeds:{...fixtures,claimed:'5'}
 },
 validateTsvFile(key,raw){parse(raw,key);},
 holdFailedFileInputs:true,
 failedFileLabels:{submitted:'submitted keys',receipt:'receipt',saved:'saved keys'},
 resetDependentFields:{submitted:['claimed'],receipt:['claimed']},
 resetDependentMessage:'The old banner count was cleared. Enter the count for this batch if available.',
 isFictionalRun:input=>Object.entries(fixtures).some(([key,value])=>norm(input[key])===value)||
  Object.entries(saveSkipExample).every(([key,value])=>norm(input[key])===value),
 run(input){return audit(input).text;},
 reviewCsv(input){
  return ['submitted_line,receipt_line,saved_line,issue_code',...audit(input).findings.map(x=>x.join(','))].join('\r\n')+'\r\n';
 },
 expected:'Submitted keys: 5; applied and present: 1; applied but not seen: 1; non-applied receipts: 2; no receipt: 1.\nOut of submitted scope: 1 receipt rows, 1 saved rows.\nBanner applied: 4; receipt applied for submitted keys: 2. Counts differ; confirm scope and meaning.\nReceipt coverage: 4/5 submitted keys. Unresolved: 2 (1 missing, 1 pending). Check these rows before retrying.\nPossible final applied count: 2 to 4 (at most one action per submitted key; only unresolved rows can change).\nWithin range, not verified. To reach the banner total, 2 of 2 unresolved rows must apply.\nSubmitted line 3 / receipt line 2: APPLIED_KEY_NOT_SEEN.\nSubmitted line 4 / receipt line 4: SKIPPED (key present; not proof of an applied action).\nSubmitted line 5 / receipt line 5: PENDING.\nSubmitted line 6: NO_RECEIPT.\nReceipt line 6: OUTSIDE_SUBMITTED_KEYS.\nSaved line 4: OUTSIDE_SUBMITTED_KEYS.\nPresence is not proof of a write or an updated value. Check batch filters and timing before treating a missing key as a failure.',
}];
})();
