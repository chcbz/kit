'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{test}=require('node:test');
const pack=vm.runInNewContext(fs.readFileSync(require.resolve('./free-receipt-reply-control.js'),'utf8'));
const tool=pack.find(entry=>entry.id==='month-end-receipt-reply-control');
const cap=pack.find(entry=>entry.id==='receipt-installment-allocation-cap');
const csv=tool.fields[0][2],head=csv.split('\n')[0];
const corrected=csv.replace('34.70','34.80').replace('89.10','89.00');
const receiptFiles=require('node:path').resolve(__dirname,'../../public/receipt-gap-review');
const capFixture=Object.fromEntries(cap.fields.map(([key,,value])=>[key,value]));
const scope=pack.find(entry=>entry.id==='receipt-close-export-scope-check');
const scopeFixture=Object.fromEntries(scope.fields.map(([key,,value])=>[key,value]));
const split=pack.find(entry=>entry.id==='bank-confirmed-ledger-split-check');
const splitFixture=Object.fromEntries(split.fields.map(([key,,value])=>[key,value]));
test('Both alternate split examples stay fictional when one source changes',()=>{
 for(const pair of Object.values(split.quickDemos)){
  assert.equal(split.isFictionalRun({...pair,bank:'different'}),true);
  assert.equal(split.isFictionalRun({...pair,ledger:'different'}),true);
 }
 assert.match(split.run(split.quickDemos.splitFixed),/All supplied payment groups balance/);
 assert.match(split.run(split.quickDemos.splitReused),/Batch comparison incomplete/);
});
test('Split summary requires complete coverage and keeps raw keys and amounts out',()=>{
 const check=ledger=>split.run({...splitFixture,ledger});
 const l=splitFixture.ledger;
 assert.match(check(l.replace('34.70','34.69')),/total is below/);
 assert.match(check(l.replace('34.70','34.71')),/total exceeds/);
 assert.match(check(l.replace('34.70','34.80').replace('59.10','59.00')),/All supplied payment groups balance/);
 for(const input of [l+'\nX,UNLINKED,USD,2.00',l.replace('L-03','L-02'),l.replace('B-20','B-30')]){
  const report=check(input);
  assert.match(report,/Batch comparison incomplete/);
  assert.doesNotMatch(report,/cancel out|UNLINKED|B-20|34\.70/);
 }
 assert.match(check(l.replace('L-03','L-99')),/Ledger CSV lines: 5, 6/);
 assert.doesNotMatch(check(l),/B-10|84\.10|L-03|34\.70/);
});
test('one bank payment to multiple ledger rows: exact match and two offsetting exceptions',()=>{
 assert.equal(split.run(splitFixture),split.expected);
 assert.equal(split.reviewCsv(splitFixture),'source,physical_line,issue\r\nbank,3,ledger_below_bank\r\nbank,4,ledger_above_bank\r\n');
 const corrected={...splitFixture,ledger:splitFixture.ledger.replace('34.70','34.80').replace('59.10','59.00')};
 assert.match(split.run(corrected),/compared: 3; matching sums: 3/);
 assert.equal(split.reviewCsv(corrected),'source,physical_line,issue\r\n');
});
test('reused ledger keys quarantine both bank groups even with equal sums',()=>{
 const input={...splitFixture,ledger:splitFixture.ledger.replace('L-03','L-01')};
 assert.match(split.run(input),/compared: 1; matching sums: 0/);
 assert.deepEqual(split.reviewCsv(input).trim().split(/\r?\n/),['source,physical_line,issue','ledger,2,reused_ledger_key','ledger,4,reused_ledger_key','bank,2,group_not_compared','bank,3,group_not_compared','bank,4,ledger_above_bank']);
});
test('duplicate bank keys and absent links stay separate; CSV retains physical lines only',()=>{
 const bank='bank_key,currency,outgoing_amount\nPRIVATE,USD,10\n\nPRIVATE,USD,10\nOTHER,USD,10';
 const ledger='bank_key,ledger_key,currency,posted_amount\nABSENT,ROW-1,USD,10.00';
 const input={bank,ledger};
 assert.match(split.run(input),/compared: 0; matching sums: 0/);
 assert.equal(split.reviewCsv(input),'source,physical_line,issue\r\nledger,2,unknown_bank_key\r\nbank,2,duplicate_bank_key\r\nbank,4,duplicate_bank_key\r\nbank,5,no_ledger_rows\r\n');
});
test('split inputs must agree on currency and use positive exact decimal amounts',()=>{
 assert.throws(()=>split.run({...splitFixture,bank:splitFixture.bank.replaceAll('USD','EUR')}),/same currency/);
 assert.throws(()=>split.run({...splitFixture,ledger:splitFixture.ledger.replace('34.70','0.00')}),/positive outgoing/);
 assert.throws(()=>split.run({...splitFixture,ledger:splitFixture.ledger.replace('34.70','-34.70')}),/nonnegative/);
 assert.throws(()=>split.run({...splitFixture,bank:splitFixture.bank.replace('84.10','84.101')}),/up to two decimals/);
});
test('either fictional file suppresses the run event even after reordering, quoting and formatting',()=>{
 const [header,...rows]=splitFixture.bank.split('\n');
 const reformatted='\uFEFF'+[header, ...rows.reverse().map(line=>line.replace(/^(B-\d+)/,'"$1"').replace('148.00','148'))].join('\r\n');
 const differentLedger=splitFixture.ledger.replace('L-01','NEW-01');
 assert.equal(split.isFictionalRun({bank:reformatted,ledger:differentLedger}),true);
 assert.equal(split.isFictionalRun({bank:splitFixture.bank.replace('B-10','BANK-10'),ledger:differentLedger}),false);
});
test('preflight preserves older document dates, flags wrong payment month and currency without sharing values',()=>{
 assert.equal(scope.run(scopeFixture),scope.expected);
 assert.equal(scope.reviewCsv(scopeFixture),'source,physical_line,issue\r\nbank,3,outside_close_month\r\nindex,3,different_currency\r\n');
 const realLayout={...scopeFixture,bank:fs.readFileSync(receiptFiles+'/example-bank-payments.csv','utf8'),
   index:fs.readFileSync(receiptFiles+'/example-receipt-index.csv','utf8')};
 assert.match(scope.run(realLayout),/Bank rows checked: 3; document rows checked: 4.\nScope findings: 0/);
 assert.equal(scope.runWithOffer(realLayout).showOffer,false);
 assert.equal(scope.isFictionalRun({...realLayout,bank:'\uFEFF'+realLayout.bank.replace(/\r?\n/g,'\r\n')}),true);
 const bad={...scopeFixture,bank:'payment_date,currency,note\n2026-02-29,usd,"private\nexample"\n2026-12-02,,hidden'};
 assert.equal(scope.reviewCsv(bad),'source,physical_line,issue\r\nbank,2,invalid_date\r\nbank,2,missing_or_invalid_currency\r\nbank,4,missing_or_invalid_currency\r\nindex,3,different_currency\r\n');
 assert.throws(()=>scope.run({...scopeFixture,month:'2026-00'}),/close month/);
 assert.throws(()=>scope.run({...scopeFixture,bank:'payment_date,currency,currency\n2026-12-02,USD,USD'}),/exactly one matching currency/);
 assert.equal(scope.isFictionalRun({...scopeFixture,bank:bad.bank}),true);
});
test('choose exact native date and currency headings without rewriting or leaking source column names',()=>{
 const input={...scopeFixture,bank:'"Posted Date","Acct Currency",Note\n2026-12-04,USD,"private\nnote"\n2027-01-02,USD,last',
   index:'CCY,Invoice Date,Vendor\nUSD,2026-11-29,Private Vendor',
   bankDate:' Posted Date ',bankCode:'Acct Currency',docDate:'Invoice Date',docCode:'CCY'};
 assert.equal(scope.reviewCsv(input),'source,physical_line,issue\r\nbank,4,outside_close_month\r\n');
 assert.doesNotMatch(scope.run(input),/Posted Date|Acct Currency|Private Vendor/);
 assert.equal(scope.runWithOffer({...input,bank:input.bank.replace('2027-01-02','2026-12-08')}).showOffer,true);
 assert.throws(()=>scope.run({...input,docDate:'invoice date'}),/matching date column/);
 assert.throws(()=>scope.run({...input,docDate:'CCY'}),/different date and currency/);
 assert.throws(()=>scope.run({...input,index:'CCY,CCY,Invoice Date\nUSD,USD,2026-11-29'}),/matching currency column/);
});
test('the downloadable unpaid-filter exercise stays fictional even with a non-sample bank file',()=>{
 const capacity=pack.find(x=>x.id==='receipt-pilot-csv-capacity-check');
 const rows=fs.readFileSync(receiptFiles+'/fictional-unpaid-bill-index.csv','utf8').trim().split('\n');
 const input={...scopeFixture,bank:'payment_date,currency\n2026-12-09,USD',index:[rows[0],...rows.slice(1).reverse()].join('\r\n')};
 assert.equal(scope.isFictionalRun(input),true);
 assert.equal(capacity.isFictionalRun(input),true);
 assert.match(scope.run(input),/document rows checked: 2.\nScope findings: 0/);
 assert.equal(scope.runWithOffer(input).showOffer,false);
 assert.equal(capacity.pilotHandoff(input),null);
 const changed={...input,index:input.index.replace('DEMO-US-017','DOCUMENT-17')};
 assert.equal(scope.isFictionalRun(changed),false);
 assert.equal(scope.runWithOffer(changed).showOffer,true);
 assert.equal(capacity.pilotHandoff(changed).index,2);
});
test('date order is explicit per file and only payments are checked against the close month',()=>{
 const input={...scopeFixture,bank:'payment_date,currency\n04/12/2026,USD',index:'document_date,currency\n10/31/2026,USD',bankFormat:'dmy',docFormat:'mdy'};
 const header='source,physical_line,issue\r\n';
 assert.equal(scope.reviewCsv(input),header);
 assert.equal(scope.runWithOffer(input).showOffer,true);
 assert.equal(scope.reviewCsv({...input,bankFormat:'mdy'}),header+'bank,2,outside_close_month\r\n');
 assert.equal(scope.reviewCsv({...input,bankFormat:'iso'}),header+'bank,2,invalid_date\r\n');
 assert.equal(scope.reviewCsv({...input,bankFormat:'mdy',bank:'payment_date,currency\n31/12/2026,USD'}),header+'bank,2,invalid_date\r\n');
 assert.equal(scope.reviewCsv({...input,month:'2024-02',bank:'payment_date,currency\n29/2/2024,USD\n30/2/2024,USD\n2024-02-21,USD'}),header+'bank,3,invalid_date\r\nbank,4,invalid_date\r\n');
 assert.throws(()=>scope.run({...input,docFormat:'auto'}),/select the date format explicitly/);
 const demo={...scopeFixture,...scope.quickDemos.regionalScope};
 assert.equal(scope.reviewCsv(demo),header);
 assert.equal(scope.isFictionalRun(demo),true);
 assert.equal(scope.runWithOffer(demo).showOffer,false);
});
test('the same parsed table twice is a scope finding and cannot reveal the offer link',()=>{
 const file='Date,Code\n2026-12-04,USD';
 const input={...scopeFixture,bank:file,index:'\uFEFF'+file.replace('\n','\r\n'),bankDate:'Date',bankCode:'Code',docDate:'Date',docCode:'Code'};
 assert.equal(scope.reviewCsv(input),'source,physical_line,issue\r\nindex,,same_table\r\n');
 assert.equal(scope.runWithOffer(input).showOffer,false);
});
test('sorting a copied CSV cannot turn it into an independent source',()=>{
 const bank='Date,Code,Memo\n2026-12-04,USD,"private\nmultiline"\n2026-12-06,USD,other\n2026-12-06,USD,other';
 const index='Memo,Code,Date\nother,USD,2026-12-06\n"private\nmultiline",USD,2026-12-04\nother,USD,2026-12-06';
 const input={...scopeFixture,bank,index,bankDate:'Date',bankCode:'Code',docDate:'Date',docCode:'Code'};
 assert.equal(scope.reviewCsv(input),'source,physical_line,issue\r\nindex,,same_table\r\n');
 assert.equal(scope.runWithOffer(input).showOffer,false);
 assert.doesNotMatch(scope.run(input),/private|multiline|2026-12-06/);
 for(const different of [index.replace(/\nother,USD,2026-12-06$/,''),index.replace('private','Private')]){
  assert.equal(scope.reviewCsv({...input,index:different}),'source,physical_line,issue\r\n');
 }
 const capacity=pack.find(x=>x.id==='receipt-pilot-csv-capacity-check');
 assert.match(capacity.run(input),/same table/);
 assert.equal(capacity.pilotHandoff(input),null);
 assert.equal(capacity.isFictionalRun({bank:'outgoing_amount,payment_date,description\n34.80,2026-12-09,Transit\n84.10,2026-12-04,"Coffee, supplies\nfictional note"'}),true);
});
test('receipt cap distinguishes fully paid installments from doubling a document and permits an open balance',()=>{
 assert.equal(cap.run(capFixture),cap.expected);
 assert.equal(cap.reviewCsv(capFixture),'receipt_csv_line,allocation_csv_line,issue\r\n3,4,over_document_total\r\n3,5,over_document_total\r\n');
});
test('matching dates and currencies do not hide exceeding the pilot cap; exports stay unchanged',()=>{
 const bank='payment_date,currency,note\n'+'2026-12-02,USD,"a\nb"\n'.repeat(101);
 const index='document_date,currency\n'+'2026-10-31,USD\n'.repeat(100);
 const input={...scopeFixture,bank,index};
 assert.match(scope.run(input),/Bank rows checked: 101; document rows checked: 100\.\nScope findings: 0\.\nPilot size: outside the 100-record limit per file \(Bank CSV 1 over\)/);
 assert.equal(scope.reviewCsv(input),'source,physical_line,issue\r\n');
 assert.equal(scope.runWithOffer(input).showOffer,false);
 assert.match(scope.run({...input,bank:bank.replace(/2026-12-02,USD,"a\nb"\n$/,'')}),/both files are within/);
 assert.equal(scope.runWithOffer({...input,bank:bank.replace(/2026-12-02,USD,"a\nb"\n$/,'')}).showOffer,true);
 assert.match(scope.run({...input,index:index+'2026-10-31,USD\n'}),/Bank CSV 1 over; Receipt index CSV 1 over/);
});
test('ambiguous receipts and repeated pairs remain out of cap arithmetic; missing keys have separate codes',()=>{
 const bills='receipt_key,currency,document_total\nA,USD,10\nA,USD,10\nB,USD,5';
 const allocations='bank_row,receipt_key,currency,applied_amount\n40,A,USD,12\n41,B,USD,5\n41,B,USD,5\n42,LOCAL,USD,2';
 assert.match(cap.run({bills,allocations}),/checked: 0; over total: 0; finding rows: 6/);
 assert.equal(cap.reviewCsv({bills,allocations}),'receipt_csv_line,allocation_csv_line,issue\r\n2,,duplicate_receipt_key\r\n3,,duplicate_receipt_key\r\n,2,ambiguous_receipt\r\n4,3,repeated_bank_receipt_pair\r\n4,4,repeated_bank_receipt_pair\r\n,5,receipt_not_in_index\r\n');
 assert.throws(()=>cap.run({bills,allocations:allocations.replaceAll('USD','GBP')}),/same currency/);
 assert.throws(()=>cap.validateCsvFile('allocations',allocations.replace(',12',',-12')),/nonnegative/);
});
const teaching=fs.readFileSync(receiptFiles+'/fictional-reply-review.csv','utf8');
const bank=fs.readFileSync(receiptFiles+'/example-bank-payments.csv','utf8');
test('opposite errors cancel at totals but not at the row level',()=>{
 assert.equal(tool.run({src:csv}),tool.expected);
 assert.equal(tool.reviewCsv({src:csv}),'csv_line,issue\r\n3,understated\r\n4,overstated\r\n');
 assert.match(tool.run({src:corrected}),/Rows checked: 3; mismatches: 0/);
});
test('quoted notes and blank lines preserve physical finding positions without exposing private fields',()=>{
 const src='\uFEFF'+head+'\r\n\r\n19,EUR,0.30,,,0.10,0.20,OK,"NAME, ""private""\r\nextra"\r\n20,EUR,1,,,0,0,Open,secret';
 const report=tool.run({src});
 assert.match(report,/CSV line 5: supported plus open falls short of the debit/);
 assert.doesNotMatch(report,/NAME|private|secret/);
 assert.equal(tool.reviewCsv({src}),'csv_line,issue\r\n5,understated\r\n');
});
test('refuses duplicate rows, mixed currencies, negative or excess-precision amounts, and broken CSV',()=>{
 for(const [value,error] of [
  [csv.replace('21,USD','18,USD'),/unique positive bank row/],
  [csv.replace('21,USD','21,CAD'),/one worksheet currency/],
  [csv.replace('34.80','-34.80'),/nonnegative/],
  [csv.replace('34.80','34.801'),/two decimals/],
  [csv+'"',/quote inside/],
  [csv.replace('Ask for the fare receipt','"unterminated'),/unterminated/],
  [head+'\n,,,,,,,,',/positive bank row/]
 ])assert.throws(()=>tool.validateCsvFile('src',value),error);
});
test('exports all findings beyond the screen cap',()=>{
 const src=head+'\n'+Array.from({length:105},(_,i)=>(i+1)+',NZD,1,,,0,0,Open,secret').join('\n');
 assert.match(tool.run({src}),/First 100 findings/);
 assert.equal(tool.reviewCsv({src}).trimEnd().split('\r\n').length,106);
});
test('the original teaching downloads work together without being counted as user inputs',()=>{
 assert.match(tool.run({src:teaching,bank}),/Rows checked: 3; mismatches: 0\.[\s\S]*Bank reference rows: 3; coverage and debit findings: 0\./);
 assert.equal(tool.normalizeExample('src',teaching),csv);
 assert.equal(tool.normalizeExample('bank',bank),'');
 assert.notEqual(tool.normalizeExample('src',teaching.replace('89.00','88.00')),csv);
 assert.throws(()=>tool.run({src:teaching.replace('Fictional only','Actual account')}),/standard reply worksheet/);
});
test('bank comparison catches missing, extra and altered debits even after worksheet math passes',()=>{
 const src=corrected.replace('21,USD','22,USD').replace('27,USD,148.00','27,USD,149.00').replace('89.00','90.00');
 const result=tool.run({src,bank});
 assert.match(result,/Rows checked: 3; mismatches: 0\.[\s\S]*coverage and debit findings: 3/);
 assert.match(result,/Bank CSV line 3: row missing from the worksheet/);
 assert.match(result,/Worksheet CSV line 4: original debit differs from bank CSV line 4/);
 assert.equal(tool.reviewCsv({src,bank}),'source,csv_line,issue,paired_bank_csv_line\r\nbank,3,not_in_worksheet,\r\nworksheet,4,original_debit_differs,4\r\nworksheet,3,not_in_bank_reference,\r\n');
 assert.throws(()=>tool.run({src,bank:bank.replaceAll('USD','GBP')}),/same currency/);
 assert.throws(()=>tool.validateCsvFile('bank',bank.replace('\n21,','\n18,')),/unique positive bank row/);
});
test('the size control and scope check use identical fictional tables without a pilot handoff',()=>{
 const size=pack.find(t=>t.id==='receipt-pilot-csv-capacity-check');
 const pair=size.quickDemos.countScopePair;
 for(const key of ['bank','index']){
  assert.equal(pair[key],scopeFixture[key]);
  for(const t of [size,scope]){
   assert.ok(t.isFictionalField(key,'\uFEFF'+pair[key].replaceAll('\n','\r\n')+'\r\n'));
   assert.ok(t.isFictionalField(key,scope.scopedRegional[key]));
   assert.ok(!t.isFictionalField(key,pair[key]+'x'));
  }
 }
 assert.equal(size.run(pair).match(/2 data records; within/g).length,2);
 assert.ok(size.isFictionalRun(pair));
 assert.equal(size.pilotHandoff(pair),null);
 assert.equal(scope.runWithOffer(scopeFixture).showOffer,false);
 assert.match(scope.reviewCsv(scopeFixture),/bank,3,outside_close_month\r\nindex,3,different_currency/);
});

test('unassigned receipts are coverage notes, not overpayments; partial payments count',()=>{
 const {omitted,partial,excess}=cap.quickDemos;
 const header='receipt_csv_line,allocation_csv_line,issue\r\n';
 for(const x of [omitted,partial,excess])assert(cap.isFictionalRun(x));
 assert.match(cap.run(omitted),/checked: 1; over total: 0; finding rows: 0\.[\s\S]*Receipt CSV lines: 3\./);
 assert.equal(cap.reviewCsv(omitted),header+'3,,no_allocation_supplied\r\n');
 assert.match(cap.run(partial),/checked: 2; over total: 0/);
 assert.equal(cap.reviewCsv(partial),header);
 assert.equal(cap.reviewCsv(excess),header+'3,3,over_document_total\r\n3,4,over_document_total\r\n');
});
test('unassigned coverage respects physical lines, duplicate keys, export privacy and limits',()=>{
 const {bills,allocations}=cap.quickDemos.omitted;
 const x={allocations,bills:bills+'\nB,USD,8.00\n\n'+Array.from({length:21},(_,i)=>'Private'+i+',USD,2.00').join('\n')};
 assert(!cap.isFictionalRun(x));
 assert.match(cap.run(x),/Coverage: 21[\s\S]*first 20/);
 assert.doesNotMatch(cap.run(x)+cap.reviewCsv(x),/Private/);
 const csv=cap.reviewCsv(x);
 assert.equal(csv.match(/no_allocation_supplied/g).length,21);
 assert.match(csv,/3,,duplicate_receipt_key\r\n4,,duplicate_receipt_key\r\n6,,no_allocation_supplied/);
 assert.ok(csv.endsWith('26,,no_allocation_supplied\r\n'));
});

test('balanced worksheet can disagree with a bank row without exposing its value',()=>{
 const {differentDebit,sameDebit}=tool.quickDemos;
 assert.equal(differentDebit.src,sameDebit.src);
 for(const input of [differentDebit,sameDebit]){
  assert.ok(tool.isFictionalRun(input));
  assert.match(tool.run(input),/Rows checked: 1; mismatches: 0/);
 }
 assert.equal(tool.reviewCsv(differentDebit),'source,csv_line,issue,paired_bank_csv_line\r\nworksheet,2,original_debit_differs,2\r\n');
 assert.equal(tool.reviewCsv(sameDebit),'source,csv_line,issue,paired_bank_csv_line\r\n');
 assert.ok(!tool.isFictionalRun({...sameDebit,bank:sameDebit.bank.replace('10.00','10.01')}));
});
