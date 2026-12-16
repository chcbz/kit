'use strict';
globalThis.KitPack=(()=>{
 const header='bank_row,currency,original_debit,candidate_receipt_rows,supported_receipt_rows,supported_amount,amount_still_unallocated,review_status,next_question';
 const teachingHeader='sample_type,bank_row,payment_usd,candidate_receipt_rows_before_reply,fictional_reply_or_evidence,document_amount_supported_usd,amount_still_unallocated_usd,review_status,next_action';
 const bankHeader='bank_source_row,payment_date,description,outgoing_amount,currency';
 const sample=header+'\n18,USD,84.10,7 and 12,12,84.10,0.00,Supported,\n21,USD,34.80,,,0.00,34.70,Open,Ask for the fare receipt\n27,USD,148.00,16 and 17,16,59.00,89.10,Partial,Ask what the rest covered';
 const bankTrial=debit=>({src:header+'\n3,USD,10.00,,,0.00,10.00,Open,',bank:bankHeader+'\n3,,,'+debit+',USD'});
 const bankTrials={differentDebit:bankTrial('11.00'),sameDebit:bankTrial('10.00')};
 const bankExample='18,USD,8410;21,USD,3480;27,USD,14800';
 const teachingExample='18,USD,8410,8410,0;21,USD,3480,0,3480;27,USD,14800,5900,8900';
 const fail=(line,message)=>{throw Error('CSV line '+line+': '+message);};
 function readCsv(input){
  const text=String(input??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  if(text.length>160000||text.includes('\u0000'))throw Error('Use a UTF-8 CSV of up to 160,000 characters.');
  const records=[];
  let line=1,start=1,cells=[],cell='',state='start';
  const field=()=>{cells.push(cell);cell='';state='start';};
  function record(){
   if(cells.length||cell||state!=='start'){
    field();records.push({line:start,cells});cells=[];
    if(records.length>1001)throw Error('Use up to 1,000 worksheet rows.');
   }
  }
  for(let i=0;i<text.length;i++){
   const ch=text[i];
   if(state==='quoted'){
    if(ch==='"'){
     if(text[i+1]==='"'){cell+='"';i++;}else state='closed';
    }else{cell+=ch;if(ch==='\n')line++;}
   }else if(ch===',')field();
   else if(ch==='\n'){record();start=++line;}
   else if(state==='closed')fail(line,'expected a comma or end of record after the closing quote.');
   else if(ch==='"'){
    if(state!=='start')fail(line,'quote inside an unquoted field.');
    state='quoted';
   }else{cell+=ch;state='bare';}
  }
  if(state==='quoted')fail(start,'unterminated quoted record.');
  record();
  return records;
 }
 function rows(input,allowed,label){
  const records=readCsv(input);
  const headings=records.shift()?.cells;
  const schema=allowed.find(value=>headings?.length===value.split(',').length&&headings.join(',')===value);
  if(!schema)throw Error('Use the '+label+' CSV header shown in the template.');
  if(!records.length)throw Error('Enter at least one completed '+label+' row.');
  return {records,schema};
 }
 const capacityDemo={
  bank:'payment_date,description,outgoing_amount\n2026-12-04,"Coffee, supplies\nfictional note",84.10\n2026-12-09,Transit,34.80',
  index:'document_date,document_ref,total\n2026-12-03,DEMO-01,84.10'
 };
 const capacityNorm=(_key,input)=>String(input??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd();
 function tableSignature(header,records){
  // Match exact cell values and duplicate multiplicity, independent of row order.
  // Only reorder columns when their exact headings identify them uniquely.
  const indexes=Array.from(header.keys());
  if(new Set(header).size===header.length)
   indexes.sort((a,b)=>header[a]<header[b]?-1:header[a]>header[b]?1:0);
  return JSON.stringify([indexes.map(i=>header[i]),
   records.map(({cells})=>JSON.stringify(indexes.map(i=>cells[i]))).sort()]);
 }
 function capacitySide(input,label){
  const records=readCsv(input).filter(({cells})=>cells.some(cell=>cell.trim()!==''));
  const header=records.shift()?.cells;
  if(!header||header.length<2||header.some(x=>!x.trim()))throw Error(label+': start with a comma-delimited header of at least two named columns.');
  for(const {line,cells} of records)if(cells.length!==header.length)fail(line,label+' record has a different field count from the header.');
  return {count:records.length,header,records,signature:tableSignature(header,records)};
 }
 const pilotRowLimit=100;
 function capacityReport({bank,index}){
  const a=capacitySide(bank,'Bank CSV'),b=capacitySide(index,'Receipt index CSV'),max=pilotRowLimit;
  const describe=(side,n)=>side+': '+n+' data record'+(n===1?'':'s')+'; '+(!n?'no data records':n>max?(n-max)+' over the 100-row limit':'within the 100-row limit')+'.';
  return [describe('Bank CSV',a.count),describe('Receipt index CSV',b.count),
    ...(a.signature===b.signature?['Both files contain the same table, even if sorted differently; select an independent document export.']:[]),
    'Count check only. Confirm the month, account, currency and independent source separately.'].join('\n');
 }
 const scopeSample={
  bank:'payment_date,description,currency\n2026-12-04,Fictional payment,USD\n2027-01-02,Outside close,USD',
  index:'document_date,document_ref,currency\n2026-11-28,Older document,USD\n2026-12-01,Other market,EUR'
 };
 const scopedRegional={
  bank:'payment_date,description,currency\n04/12/2026,Fictional payment,USD\n31/12/2026,Fictional closing payment,USD',
  index:'document_date,document_ref,currency\n11/28/2026,Fictional older document,USD\n12/03/2026,Fictional current document,USD'
 };
 // The other public downloads are on /receipt-gap-review/, not in the form's own preset.
 const offerSample={
  bank:'bank_source_row,payment_date,description,outgoing_amount,currency\n18,2026-12-04,Harbor Office payment,84.10,USD\n21,2026-12-09,Pier Transit fare,34.80,USD\n27,2026-12-14,Seabrook Parts payment,148.00,USD',
  index:'document_source_row,document_date,vendor,document_total,currency,fictional_reference\n7,2026-11-28,Harbor Office,84.10,USD,DEMO-US-007\n12,2026-12-03,Harbor Office,84.10,USD,DEMO-US-012\n16,2026-12-10,Seabrook Parts,59.00,USD,DEMO-US-016\n17,2026-12-11,Seabrook Parts,89.00,USD,DEMO-US-017'
 };
 const unpaidIndex=[offerSample.index.split('\n')[0],...offerSample.index.split('\n').filter(row=>/^(16|17),/.test(row))].join('\n');
 const receiptDemoSignatures=new Set([
  ...[capacityDemo,scopeSample,offerSample,scopedRegional].flatMap(demo=>[demo.bank,demo.index]),
  unpaidIndex
 ].map(value=>capacitySide(value,'Fictional CSV').signature));
 const receiptSampleField=(key,value)=>['bank','index'].includes(key)&&
  [capacityDemo,scopeSample,scopedRegional,offerSample].some(pair=>capacityNorm(key,value)===pair[key]);
 const receiptDemoRun=input=>['bank','index'].some(key=>{
  try{return receiptDemoSignatures.has(capacitySide(input[key],'CSV').signature);}
  catch{return false;}
 });
 const civilDate=value=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const time=Date.parse(value+'T00:00:00Z');
  return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value;
 };
 const dateFormats=new Set(['iso','dmy','mdy']);
 function scopeDay(value,format){
  if(format==='iso')return civilDate(value)?value:null;
  const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if(!m)return null;
  const [day,month]=format==='dmy'?[m[1],m[2]]:[m[2],m[1]];
  const iso=m[3]+'-'+month.padStart(2,'0')+'-'+day.padStart(2,'0');
  return civilDate(iso)?iso:null;
 }
 function closeScope({bank,index,month,currency,bankDate='',bankCode='',docDate='',docCode='',bankFormat='iso',docFormat='iso'}){
  if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))throw Error('Enter a close month in YYYY-MM format (2000–2099).');
  if(!/^[A-Z]{3}$/.test(currency))throw Error('Enter the expected three-letter uppercase currency code.');
  const findings=[],counts={},signatures={};
  let fictional=false;
  for(const [side,label,input,dateField,currencyField,format] of [
    ['bank','Bank CSV',bank,bankDate.trim()||'payment_date',bankCode.trim()||'currency',bankFormat],
    ['index','Receipt index CSV',index,docDate.trim()||'document_date',docCode.trim()||'currency',docFormat]
  ]){
   if(!dateFormats.has(format))throw Error(label+': select the date format explicitly.');
   const {header,records,signature}=capacitySide(input,label);
   signatures[side]=signature;
   fictional ||= receiptDemoSignatures.has(signature);
   const col=(key,kind)=>{
    if(key.length>240||/[\r\n]/.test(key))throw Error(label+': use a single-line '+kind+' heading of up to 240 characters.');
    const candidates=header.flatMap((name,i)=>name.trim()===key?[i]:[]);
    if(candidates.length!==1)throw Error(label+': expected exactly one matching '+kind+' column. Check the heading and for duplicates.');
    return candidates[0];
   };
   const d=col(dateField,'date'),c=col(currencyField,'currency');
   if(d===c)throw Error(label+': select different date and currency columns.');
   if(!records.length)throw Error(label+': provide at least one data record.');
   counts[side]=records.length;
   for(const {line,cells} of records){
    const day=scopeDay(cells[d],format),code=cells[c];
    if(!day)findings.push([side,line,'invalid_date']);
    else if(side==='bank'&&!day.startsWith(month+'-'))findings.push([side,line,'outside_close_month']);
    if(!/^[A-Z]{3}$/.test(code))findings.push([side,line,'missing_or_invalid_currency']);
    else if(code!==currency)findings.push([side,line,'different_currency']);
   }
  }
  if(signatures.bank===signatures.index)findings.push(['index','','same_table']);
  return {counts,findings,fictional};
 }
 const cents=(value,line,label)=>{
  const match=/^(\d{1,11})(?:\.(\d{1,2}))?$/.exec(value);
  if(!match)fail(line,label+' must be nonnegative with up to two decimals and no currency symbol or separators. Use 0 when none is supported.');
  return BigInt(match[1])*100n+BigInt((match[2]||'').padEnd(2,'0'));
 };
 function rowId(id,line,seen){
  if(!/^[1-9]\d{0,8}$/.test(id)||seen.has(id))fail(line,'use a unique positive bank row number with no leading zeros.');
 }
 const validCurrency=code=>/^(USD|CAD|EUR|GBP|AUD|NZD)$/.test(code);
 function analyze(src){
  const {records,schema}=rows(src,[header,teachingHeader],'reply worksheet'),items=new Map(),findings=[];
  let debit=0n,supported=0n,open=0n,currency='';
  for(const {line,cells} of records){
   if(cells.length!==9)fail(line,'expected nine fields. Quote text containing commas or newlines.');
   const teaching=schema===teachingHeader;
   if(teaching&&cells[0]!=='Fictional only')fail(line,'use the standard reply worksheet for real records.');
   const [id,code,rawDebit]=teaching?[cells[1],'USD',cells[2]]:cells;
   rowId(id,line,items);
   if(!validCurrency(code)||currency&&currency!==code)fail(line,'use one worksheet currency: USD, CAD, EUR, GBP, AUD or NZD.');
   currency=code;
   const d=cents(rawDebit,line,'original_debit'),s=cents(cells[5],line,'supported_amount'),o=cents(cells[6],line,'amount_still_unallocated');
   if(d===0n)fail(line,'original_debit must be positive. Exclude credits, reversals and zero rows.');
   debit+=d;supported+=s;open+=o;
   if(s+o!==d)findings.push({line,issue:s+o>d?'overstated':'understated'});
   items.set(id,{line,code,d,s,o});
  }
  return {items,findings,debit,supported,open,currency,teaching:schema===teachingHeader};
 }
 function bankRows(input){
  const {records}=rows(input,[bankHeader],'bank reference'),items=new Map();
  let currency='';
  for(const {line,cells} of records){
   if(cells.length!==5)fail(line,'expected five fields in the bank reference.');
   const [id,,,amount,code]=cells;
   rowId(id,line,items);
   if(!validCurrency(code)||currency&&currency!==code)fail(line,'use a single supported currency in the bank reference.');
   currency=code;
   const d=cents(amount,line,'outgoing_amount');
   if(d===0n)fail(line,'outgoing_amount must be positive.');
   items.set(id,{line,code,d});
  }
  return {items,currency};
 }
 function compare({src,bank}){
  const r=analyze(src);
  if(!String(bank??'').replace(/^\uFEFF/,'').trim())return {...r,reference:null,coverage:[]};
  const reference=bankRows(bank);
  if(reference.currency!==r.currency)throw Error('Reply worksheet and bank reference must use the same currency.');
  const coverage=[];
  for(const [id,original] of reference.items){
   const reply=r.items.get(id);
   if(!reply)coverage.push({side:'bank',line:original.line,issue:'not_in_worksheet'});
   else if(reply.d!==original.d)coverage.push({side:'worksheet',line:reply.line,bankLine:original.line,issue:'original_debit_differs'});
  }
  for(const [id,reply] of r.items)if(!reference.items.has(id))
   coverage.push({side:'worksheet',line:reply.line,issue:'not_in_bank_reference'});
  return {...r,reference,coverage};
 }
 const money=n=>{const v=n<0n?-n:n;return (n<0n?'-':'')+v/100n+'.'+String(v%100n).padStart(2,'0');};
 const billHeader='receipt_key,currency,document_total';
 const allocationHeader='bank_row,receipt_key,currency,applied_amount';
 const billExample=billHeader+'\nR-01,USD,148.00\nR-02,USD,84.10\nR-03,USD,59.00';
 const allocationExample=allocationHeader+'\n18,R-01,USD,59.00\n21,R-01,USD,89.00\n27,R-02,USD,84.10\n28,R-02,USD,84.10\n29,R-03,USD,25.00';
 const keyValid=key=>/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(key);
 function allocationRows(input,bills){
  const {records}=rows(input,[bills?billHeader:allocationHeader],bills?'receipt totals':'allocations');
  let currency='';
  const items=records.map(({line,cells})=>{
   if(cells.length!==(bills?3:4))fail(line,bills?'expected three receipt total fields.':'expected four allocation fields.');
   const [key,code,amount]=bills?cells:cells.slice(1);
   if(!bills&&!/^[1-9]\d{0,8}$/.test(cells[0]))fail(line,'bank_row must be a positive source row number with no leading zeros.');
   if(!keyValid(key))fail(line,'receipt_key must be a stable short key of letters, digits, dots, underscores or hyphens.');
   if(!validCurrency(code)||(currency&&currency!==code))fail(line,'use one currency: USD, CAD, EUR, GBP, AUD or NZD.');
   currency=code;
   const amountCents=cents(amount,line,bills?'document_total':'applied_amount');
   if(amountCents===0n)fail(line,'amount must be positive; exclude credits and reversals.');
   return {line,key,amount:amountCents,bank:bills?'':cells[0]};
  });
  return {items,currency};
 }
 const coverageBills=billHeader+'\nA,USD,10.00\nB,USD,8.00';
 const firstOnly=allocationHeader+'\n18,A,USD,10.00';
 const coverageTrials={
  omitted:{bills:coverageBills,allocations:firstOnly},
  partial:{bills:coverageBills,allocations:firstOnly+'\n21,B,USD,3.00'},
  excess:{bills:coverageBills,allocations:firstOnly+'\n21,B,USD,3.00\n22,B,USD,6.00'}
 };
 function allocationAudit({bills,allocations}){
  const index=allocationRows(bills,true),assignments=allocationRows(allocations,false);
  if(index.currency!==assignments.currency)throw Error('Both files must use the same currency.');
  const documents=new Map(),groups=new Map(),findings=[];
  const add=(receipt,allocation,issue)=>findings.push([receipt,allocation,issue]);
  for(const item of index.items){
   if(!documents.has(item.key))documents.set(item.key,[]);
   documents.get(item.key).push(item);
  }
  for(const item of assignments.items){
   if(!groups.has(item.key))groups.set(item.key,[]);
   groups.get(item.key).push(item);
  }
  for(const records of documents.values())if(records.length>1)
   for(const record of records)add(record.line,'','duplicate_receipt_key');
  let checked=0,over=0;
  for(const [key,assigns] of groups){
   const matches=documents.get(key);
   if(!matches){for(const row of assigns)add('',row.line,'receipt_not_in_index');continue;}
   if(matches.length!==1){for(const row of assigns)add('',row.line,'ambiguous_receipt');continue;}
   const [doc]=matches,counts=new Map();
   for(const row of assigns)counts.set(row.bank,1+(counts.get(row.bank)||0));
   if(counts.size!==assigns.length){
    for(const row of assigns)if(counts.get(row.bank)>1)add(doc.line,row.line,'repeated_bank_receipt_pair');
    continue;
   }
   checked++;
   const applied=assigns.reduce((sum,entry)=>sum+entry.amount,0n);
   if(applied>doc.amount){
    over++;
    for(const row of assigns)add(doc.line,row.line,'over_document_total');
   }
  }
  const uncovered=[];
  for(const [key,records] of documents){
   if(records.length===1&&!groups.has(key))uncovered.push([records[0].line,'','no_allocation_supplied']);
  }
  return {checked,over,findings,uncovered};
 }
 const splitHeaders={bank:'bank_key,currency,outgoing_amount',ledger:'bank_key,ledger_key,currency,posted_amount'};
 const splitDemo={
  bank:splitHeaders.bank+'\nB-10,USD,84.10\nB-20,USD,34.80\nB-30,USD,148.00',
  ledger:splitHeaders.ledger+'\nB-10,L-01,USD,40.00\nB-10,L-02,USD,44.10\nB-20,L-03,USD,34.70\nB-30,L-04,USD,59.10\nB-30,L-05,USD,89.00'
 };
 function splitRows(input,key){
  const ledger=key==='ledger';
  const {records}=rows(input,[splitHeaders[key]],ledger?'confirmed ledger':'posted bank');
  let currency='';
  const entries=records.map(({line,cells})=>{
   if(cells.length!==(ledger?4:3))fail(line,'unexpected column count.');
   const [bank,id,code,raw]=ledger?cells:[cells[0],'',cells[1],cells[2]];
   if(!keyValid(bank)||ledger&&!keyValid(id))fail(line,'use stable row keys of 1–80 letters, digits, dots, underscores or hyphens, starting with a letter or digit.');
   if(!validCurrency(code)||currency&&code!==currency)fail(line,'use one supported currency: USD, CAD, EUR, GBP, AUD or NZD.');
   currency=code;
   const amount=cents(raw,line,ledger?'posted_amount':'outgoing_amount');
   if(amount===0n)fail(line,'use positive outgoing amounts; exclude zero amounts, reversals and credits.');
   return {line,bank,id,amount};
  });
  return {entries,currency,signature:JSON.stringify([currency,entries.map(({bank,id,amount})=>[bank,id,String(amount)]).sort()])};
 }
 const splitPairs={
  splitOffset:splitDemo,
  splitFixed:{...splitDemo,ledger:splitDemo.ledger.replace('34.70','34.80').replace('59.10','59.00')},
  splitReused:{...splitDemo,ledger:splitDemo.ledger.replace('L-03','L-01')}
 };
 const extraLedgerSignatures=new Set([splitPairs.splitFixed,splitPairs.splitReused].map(pair=>splitRows(pair.ledger,'ledger').signature));
 const splitSignatures=Object.fromEntries(Object.entries(splitDemo).map(([key,input])=>[key,splitRows(input,key).signature]));
 function isSplitDemo(key,input){
  try{const signature=splitRows(input,key).signature;return signature===splitSignatures[key]||(key==='ledger'&&extraLedgerSignatures.has(signature));}catch{return false;}
 }
 const splitLabels={
  duplicate_bank_key:'bank key appears more than once',
  unknown_bank_key:'linked bank key is not in the supplied bank CSV',
  reused_ledger_key:'ledger key is repeated; affected groups are not compared',
  no_ledger_rows:'no confirmed ledger rows supplied',
  group_not_compared:'conflicting keys prevent a reliable comparison',
  ledger_below_bank:'confirmed ledger sum is below the bank amount',
  ledger_above_bank:'confirmed ledger sum exceeds the bank amount'
 };
 function splitAudit({bank,ledger}){
  const b=splitRows(bank,'bank'),l=splitRows(ledger,'ledger');
  if(b.currency!==l.currency)throw Error('Use the same currency in both files.');
  const index=new Map(),assign=new Map(),usage=new Map(),findings=[];
  const push=(m,key,value)=>{if(!m.has(key))m.set(key,[]);m.get(key).push(value);};
  for(const row of b.entries)push(index,row.bank,row);
  for(const row of l.entries){push(assign,row.bank,row);push(usage,row.id,row);}
  let checked=0,matched=0,net=0n;
  const sources=new Map();
  for(const row of l.entries){
   if(!index.has(row.bank))findings.push(['ledger',row.line,'unknown_bank_key']);
   if(usage.get(row.id).length>1)findings.push(['ledger',row.line,'reused_ledger_key']);
  }
  for(const [key,group] of index){
   if(group.length>1){for(const row of group)findings.push(['bank',row.line,'duplicate_bank_key']);continue;}
   const [row]=group,lines=assign.get(key)||[];
   if(!lines.length){findings.push(['bank',row.line,'no_ledger_rows']);continue;}
   if(lines.some(line=>usage.get(line.id).length>1)){findings.push(['bank',row.line,'group_not_compared']);continue;}
   const total=lines.reduce((sum,line)=>sum+line.amount,0n);
   checked++;
   net+=total-row.amount;
   if(total!==row.amount)sources.set(row.line,lines.map(item=>item.line));
   if(total===row.amount)matched++;else findings.push(['bank',row.line,total<row.amount?'ledger_below_bank':'ledger_above_bank']);
  }
  const complete=checked===b.entries.length&&l.entries.every(row=>index.has(row.bank));
  const summary=!complete?'Batch comparison incomplete. Resolve unlinked or ambiguous rows first.':
    matched===checked?'All supplied payment groups balance.':
    net===0n?'Batch totals agree, but group differences cancel out.':
    net<0n?'Combined ledger total is below the bank total.':'Combined ledger total exceeds the bank total.';
  return {bankRows:b.entries.length,checked,matched,findings,summary,sources};
 }
 return [{
  id:'bank-confirmed-ledger-split-check',title:'One bank payment to several ledger rows check',zh:'一笔银行付款对应多条已确认分录核对',
  desc:'Check whether confirmed posted ledger rows add up to each outgoing bank payment. Flag shortages, excess and reused ledger row keys even when batch totals agree. Runs locally.',
  zhDesc:'本地逐笔核对已确认的过账分录合计是否等于对应银行付款；识别少计、多计和分录重复使用，即使整批总额相等。',
  evidence:['https://github.com/OfinTech/ofinTech-Desk/issues/49','https://github.com/avuny/books/issues/678'],
  fields:[['bank','Posted bank payments CSV',splitDemo.bank,'area'],['ledger','Confirmed posted ledger rows CSV',splitDemo.ledger,'area']],
  quickDemos:splitPairs,
  validateCsvFile:(key,input)=>splitRows(input,key),
  normalizeExample:(key,input)=>isSplitDemo(key,input)?splitDemo[key]:capacityNorm(key,input),
  isFictionalRun:input=>Object.keys(splitDemo).some(key=>isSplitDemo(key,input[key])),
  clearExamplePeersWhen:(key,input)=>!isSplitDemo(key,input),
  clearExamplePeersOnCsv:true,preserveEditedExamplePeers:true,
  maxInputChars:160000,discardPriorOnFile:true,holdFailedFileInputs:true,
  failedFileLabels:{bank:'posted bank payments CSV',ledger:'confirmed ledger rows CSV'},
  run(input){
   const {bankRows,checked,matched,findings,summary,sources}=splitAudit(input);
   return ['Bank rows supplied: '+bankRows+'; compared: '+checked+'; matching sums: '+matched+'.',
    'Findings: '+findings.length+'.',
    summary,
    ...findings.slice(0,100).map(([side,line,issue])=>{
     const rows=side==='bank'&&sources.get(line);
     const trace=rows?' Ledger CSV lines: '+rows.slice(0,12).join(', ')+(rows.length>12?' and '+(rows.length-12)+' more':'')+'.':'';
     return (side==='bank'?'Bank':'Ledger')+' CSV line '+line+': '+splitLabels[issue]+'.'+trace;
    }),
    ...(findings.length>100?['First 100 findings shown; download the CSV for the full list.']:[]),
    'Checks assigned amounts only. Does not suggest matches, verify posting or approve reconciliation.'].join('\n');
  },
  reviewCsv(input){return ['source,physical_line,issue',...splitAudit(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
  expected:'Bank rows supplied: 3; compared: 3; matching sums: 1.\nFindings: 2.\nBatch totals agree, but group differences cancel out.\nBank CSV line 3: confirmed ledger sum is below the bank amount. Ledger CSV lines: 4.\nBank CSV line 4: confirmed ledger sum exceeds the bank amount. Ledger CSV lines: 5, 6.\nChecks assigned amounts only. Does not suggest matches, verify posting or approve reconciliation.'
 },{
  id:'receipt-pilot-csv-capacity-check',title:'Month-end receipt pilot CSV row-count check',zh:'月结票据试点 CSV 行数核对',
  desc:'Count data records in a bank export and a separate receipt-index CSV before the 100-row-per-file pilot. Quoted multiline fields count as one record. Files stay in the browser.',
  zhDesc:'本地核对银行导出和独立票据索引两份 CSV 是否分别在 100 条数据以内。引号内换行仍算同一条，不上传。',
  evidence:['https://www.zoho.com/us/books/help/bills/other-actions.html#export','https://www.rfc-editor.org/rfc/rfc4180.html#section-2','https://kit.chcbz.net/receipt-gap-review/#pilot-offer-scope'],
  fields:[['bank','Bank export CSV',capacityDemo.bank,'area'],['index','Independent receipt index CSV',capacityDemo.index,'area']],
  validateCsvFile:(key,input)=>capacitySide(input,key==='bank'?'Bank CSV':'Receipt index CSV'),
  normalizeExample:capacityNorm,
  isFictionalRun:receiptDemoRun,
  quickDemos:{countScopePair:scopeSample},
  isFictionalField:receiptSampleField,
  clearExamplePeersWhen:(key,input)=>!receiptSampleField(key,input),
  clearExamplePeersOnCsv:true,preserveEditedExamplePeers:true,
  examplePeerNotice:'The other fictional CSV was cleared. Open the matching real export before comparing.',
  pilotHandoff({bank,index}){
   const a=capacitySide(bank,'Bank CSV'),b=capacitySide(index,'Receipt index CSV');
   if([a,b].some(x=>x.count<1||x.count>pilotRowLimit||receiptDemoSignatures.has(x.signature))||a.signature===b.signature)return null;
   return {bank:a.count,index:b.count};
  },
  run:capacityReport,
  expected:'Bank CSV: 2 data records; within the 100-row limit.\nReceipt index CSV: 1 data record; within the 100-row limit.\nCount check only. Confirm the month, account, currency and independent source separately.'
 },{
  id:'receipt-close-export-scope-check',title:'Month-end bank and receipt export scope check',zh:'月结银行流水与票据导出范围核对',
  desc:'Check payment dates, currency codes and the 100-record pilot limit in two local CSVs. An older document is not treated as an out-of-period payment.',
  zhDesc:'本地核对两份 CSV 的付款月份、币种，以及是否超过每份 100 条的试单上限。较早开具的票据不会因此被当作跨期付款。',
  evidence:['https://www.zoho.com/us/books/help/bills/other-actions.html#export','https://www.rfc-editor.org/rfc/rfc3339.html#section-5.6','https://kit.chcbz.net/receipt-gap-review/#export-coverage'],
  fields:[['bank','Bank payments CSV',scopeSample.bank,'area'],['index','Independent document index CSV',scopeSample.index,'area'],
   ['month','Bank payment close month (YYYY-MM)','2026-12','text'],['currency','Expected three-letter currency code','USD','text'],
   ['bankDate','Bank date heading','','text'],['bankCode','Bank currency heading','','text'],
   ['docDate','Document date heading','','text'],['docCode','Document currency heading','','text'],
   ['bankFormat','Bank date format','iso','text'],['docFormat','Document date format','iso','text']],
  validateCsvFile:(key,input)=>capacitySide(input,key==='bank'?'Bank CSV':'Receipt index CSV'),
  normalizeExample:capacityNorm,
  scopedRegional,
  quickDemos:{regionalScope:{...scopedRegional,bankFormat:'dmy',docFormat:'mdy'}},
  isFictionalRun:receiptDemoRun,
  isFictionalField:receiptSampleField,
  clearExamplePeersWhen:(key,input)=>Object.hasOwn(scopeSample,key)&&!receiptSampleField(key,input),
  clearExamplePeersOnCsv:true,preserveEditedExamplePeers:true,
  examplePeerFields:['bank','index'],
  examplePeerNotice:'The other fictional CSV was cleared. Open the matching real export before comparing.',
  run(input){return this.runWithOffer(input).text;},
  runWithOffer(input){
   const {counts,findings,fictional}=closeScope(input);
   const excess=[['Bank CSV',counts.bank],['Receipt index CSV',counts.index]]
     .filter(([,n])=>n>pilotRowLimit).map(([name,n])=>name+' '+(n-pilotRowLimit)+' over');
   const capacity=excess.length?'Pilot size: outside the 100-record limit per file ('+excess.join('; ')+').'
     :'Pilot size: both files are within the 100-record limit; this checks size only.';
   const labels={outside_close_month:'payment is outside the close month',invalid_date:'missing or invalid calendar date',
    same_table:'both inputs contain the same table, even if sorted differently; select a separate document export',
    missing_or_invalid_currency:'missing or invalid currency code',different_currency:'currency differs from the expected code'};
   const text=['Bank rows checked: '+counts.bank+'; document rows checked: '+counts.index+'.',
    'Scope findings: '+findings.length+'.',
    ...findings.slice(0,80).map(([side,line,code])=>line===''?labels[code]+'.':(side==='bank'?'Bank':'Document')+' CSV line '+line+': '+labels[code]+'.'),
    ...(findings.length>80?['First 80 shown; download positions for the rest.']:[]),
    capacity,
    'Checks supplied dates, currency labels and record counts only. Account, completeness, independent provenance and matches are not verified.'].join('\n');
   return {text,showOffer:!fictional&&!findings.length&&!excess.length,fictional};
  },
  reviewCsv(input){return ['source,physical_line,issue',...closeScope(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
  expected:'Bank rows checked: 2; document rows checked: 2.\nScope findings: 2.\nBank CSV line 3: payment is outside the close month.\nDocument CSV line 3: currency differs from the expected code.\nPilot size: both files are within the 100-record limit; this checks size only.\nChecks supplied dates, currency labels and record counts only. Account, completeness, independent provenance and matches are not verified.'
 },{
  id:'month-end-receipt-reply-control',title:'Month-end receipt worksheet balance check',zh:'月结票据回复表逐行验算',
  desc:'Find outgoing bank rows where supported receipts plus the open amount do not add up to the debit, even when the worksheet total balances. Open your reply CSV locally.',
  zhDesc:'在浏览器本地打开票据回复 CSV，找出已佐证金额加未核销额不等于原支出的行，即使表尾总额刚好平衡。',
  evidence:['https://www.freelancer.com/api/projects/0.1/projects/40838502/?full_description=true','https://kit.chcbz.net/receipt-gap-review/workflow-invite.html#reply-control'],
  fields:[['src','Completed reply worksheet CSV',sample,'area'],['bank','Independent bank reference CSV (optional)','','area']],
  quickDemos:bankTrials,
  isFictionalRun:({src,bank})=>Object.values(bankTrials).some(pair=>pair.src===src&&pair.bank===bank),
  bankHeader,
  validateCsvFile:(key,src)=>{if(key==='bank')bankRows(src);else analyze(src);},
  normalizeExample(key,src){
   const text=String(src).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd();
   if(!text)return '';
   try{
    const result=key==='bank'?bankRows(text):analyze(text);
    if(key==='bank'&&[...result.items].map(([id,{code,d}])=>[id,code,d].join(',')).join(';')===bankExample)return '';
    if(key==='src'&&result.teaching&&[...result.items].map(([id,{code,d,s,o}])=>[id,code,d,s,o].join(',')).join(';')===teachingExample)return sample;
   }catch{}
   return text;
  },
  run(input){
   const {items,findings,debit,supported,open,currency,reference,coverage}=compare(input);
   const details=[
    ...findings.map(x=>'CSV line '+x.line+': supported plus open '+(x.issue==='overstated'?'exceeds':'falls short of')+' the debit.'),
    ...coverage.map(x=>x.issue==='not_in_worksheet'?'Bank CSV line '+x.line+': row missing from the worksheet.':
     x.issue==='not_in_bank_reference'?'Worksheet CSV line '+x.line+': row not found in the bank reference.':
      'Worksheet CSV line '+x.line+': original debit differs from bank CSV line '+x.bankLine+'.')
   ];
   return ['Rows checked: '+items.size+'; mismatches: '+findings.length+'.',
    'Totals ('+currency+'): debit '+money(debit)+'; supported '+money(supported)+'; open '+money(open)+'.',
    'Supported plus open minus debit: '+money(supported+open-debit)+'.',
    ...(reference?['Bank reference rows: '+reference.items.size+'; coverage and debit findings: '+coverage.length+'.']:[]),
    ...details.slice(0,100),
    ...(details.length>100?['First 100 findings shown; download the CSV for the full list.']:[])].join('\n');
  },
  reviewCsv(input){
   const {findings,reference,coverage}=compare(input);
   const result=reference?['source,csv_line,issue,paired_bank_csv_line',...findings.map(x=>'worksheet,'+x.line+','+x.issue+','),
    ...coverage.map(x=>[x.side,x.line,x.issue,x.bankLine??''].join(','))]:['csv_line,issue',...findings.map(x=>x.line+','+x.issue)];
   return result.join('\r\n')+'\r\n';
  },
  expected:'Rows checked: 3; mismatches: 2.\nTotals (USD): debit 266.90; supported 143.10; open 123.80.\nSupported plus open minus debit: 0.00.\nCSV line 3: supported plus open falls short of the debit.\nCSV line 4: supported plus open exceeds the debit.'
 },{
  id:'receipt-installment-allocation-cap',title:'Receipt installment allocation check',zh:'分期付款票据分摊上限检查',
  desc:'Find receipts whose applied payments add up to more than the document total. Compare a receipt-total list with a separate, confirmed allocation CSV locally.',
  zhDesc:'本地对照票据金额表和已确认的分摊 CSV，找出累计分摊超过票据总额的单据；按票据键归组，不猜测匹配。',
  evidence:['https://www.freelancer.com/api/projects/0.1/projects/40838502/?full_description=true','https://www.zoho.com/us/books/help/bills/other-actions.html#export'],
  fields:[['bills','Receipt totals CSV',billExample,'area'],['allocations','Confirmed allocations CSV',allocationExample,'area']],
  quickDemos:coverageTrials,
  isFictionalRun(input){
   return Object.values(coverageTrials).some(trial=>Object.keys(trial).every(key=>this.normalizeExample(key,input[key])===trial[key]));
  },
  validateCsvFile:(key,input)=>allocationRows(input,key==='bills'),
  normalizeExample:(_key,input)=>String(input).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd(),
  clearExamplePeersWhen:(key,input)=>String(input).trimEnd()!==(key==='bills'?billExample:allocationExample),
  clearExamplePeersOnCsv:true,
  preserveEditedExamplePeers:true,
  run(input){
   const {checked,over,findings,uncovered}=allocationAudit(input);
   const messages={duplicate_receipt_key:'duplicate receipt key; not compared',receipt_not_in_index:'receipt key not in index',
    ambiguous_receipt:'receipt key is ambiguous; not compared',repeated_bank_receipt_pair:'repeated bank/receipt pair; confirm before combining',
    over_document_total:'part of a group above its receipt total'};
   return ['Receipt groups checked: '+checked+'; over total: '+over+'; finding rows: '+findings.length+'.',
    ...(uncovered.length?['Coverage: '+uncovered.length+' unique receipt(s) without a supplied allocation. Not checked against the cap; not proof of nonpayment.',
     'Receipt CSV lines: '+uncovered.slice(0,20).map(row=>row[0]).join(', ')+(uncovered.length>20?' (first 20; see CSV for all).':'.')]:[]),
    ...findings.slice(0,100).map(([a,b,code])=>'Receipt CSV line '+(a||'—')+' / allocation CSV line '+(b||'—')+': '+messages[code]+'.'),
    ...(findings.length>100?['First 100 findings shown; download the CSV for the full list.']:[])].join('\n');
  },
  reviewCsv(input){
   const {findings,uncovered}=allocationAudit(input);
   return ['receipt_csv_line,allocation_csv_line,issue',...findings.concat(uncovered).map(row=>row.join(','))].join('\r\n')+'\r\n';},
  expected:'Receipt groups checked: 3; over total: 1; finding rows: 2.\nReceipt CSV line 3 / allocation CSV line 4: part of a group above its receipt total.\nReceipt CSV line 3 / allocation CSV line 5: part of a group above its receipt total.'
 }];
})();
