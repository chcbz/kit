'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(__dirname+'/free-csv-delivery-handoff.js','utf8')+'\nglobalThis.KitPack')
 .find(tool=>tool.id==='bank-statement-export-balance-tieout');
const sample=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
test('both public account-vs-local currency examples are fictional but changed amounts are not',()=>{
 const guide=fs.readFileSync(require('node:path').join(__dirname,'../../public/collections/commerce/bank-csv-import-checklist.html'),'utf8');
 const [, data]=guide.match(/id="bank-account-vs-local-currency"[\s\S]*?<pre><code>([^<]+)<\/code>/);
 const wrong=data.replace('signed_amount','account_amount').replace('local_amount','signed_amount');
 const input={...sample,closing:'490.00',count:'2'};
 for (const [csv,mismatches] of [[data,0],[wrong,2]]) {
  assert.equal(tool.normalizeExample('data','\ufeff'+csv.replaceAll('\n','\r\n')+'\r\n'),sample.data);
  assert.equal(tool.clearExamplePeersWhen('data',csv),false);
  assert.match(tool.run({...input,data:csv}),new RegExp('closing balance: 0\\.00[\\s\\S]*mismatches: '+mismatches+';'));
 }
 const changed=data.replace('-20.00','-21.00');
 assert.equal(tool.normalizeExample('data',changed),changed);
 assert.equal(tool.clearExamplePeersWhen('data',changed),true);
});
test('running balances catch two offsetting breaks at source positions, even though totals match',()=>{
 const input={...sample,data:tool.runningSample};
 assert.equal(tool.normalizeExample('data',tool.runningSample+'\n'),sample.data);
 assert.equal(tool.clearExamplePeersWhen('data',tool.runningSample),false);
 assert.match(tool.run(input),/closing balance: 0\.00[\s\S]*points checked: 4; mismatches: 2; rows without a balance: 0/);
 assert.equal(tool.reviewCsv(input),'csv_line,finding\r\n3,running_balance_step_mismatch\r\n4,running_balance_step_mismatch\r\n');
});
test('running balances preserve same-day source order, flag blank spans, and decline reversed dates',()=>{
 const h='posted_date,deposit_amount,withdrawal_amount,running_balance\n';
 const input={...sample,data:h+'2026-12-01,1,,501\n2026-12-01,,2,\n2026-12-03,1,,501\n2026-12-03,1,,502'};
 assert.match(tool.run(input),/points checked: 3; mismatches: 1; rows without a balance: 1/);
 assert.equal(tool.reviewCsv(input),'csv_line,finding\r\n3,running_balance_missing\r\n4,running_balance_span_mismatch\r\n');
 const out={...sample,data:h+'2026-12-02,2,,502\n2026-12-01,1,,503'};
 assert.match(tool.run(out),/Running balances not checked: posted dates go backwards at CSV line 3/);
 assert.equal(tool.reviewCsv(out),'csv_line,finding\r\n3,running_balance_order_reversal\r\n');
 assert.throws(()=>tool.validateCsvFile('data',h+'2026-12-02,2,,1e2'),/CSV line 2 running balance/);
 assert.throws(()=>tool.validateCsvFile('data','posted_date,signed_amount,running_balance,RUNNING_BALANCE'),/at most one running_balance/);
});
test('statement export excludes out-of-window rows from movement and never exports raw bank values',()=>{
 assert.equal(tool.run(sample),tool.expected);
 const data='\ufeffmemo,signed_amount,posted_date\r\n"Private\r\ntext",+0.20,2026-12-01\r\nfirst,-0.10,2026-12-31\r\nlast,-15,2027-01-01';
 const input={...sample,data,opening:'-1.00',closing:'-0.90',count:'2'};
 assert.match(tool.run(input),/Computed minus statement closing balance: 0.00/);
 assert.match(tool.run(input),/Rows minus independent statement count: 0/);
 assert.equal(tool.reviewCsv(input),'csv_line,finding\r\n5,outside_statement_period\r\n');
});
test('handles leap day, header only, and exact cents at the twelve-digit balance limit',()=>{
 const base={...sample,start:'2024-02-29',end:'2024-02-29',count:'',opening:'999999999999.98',closing:'999999999999.99'};
 assert.match(tool.run({...base,data:'posted_date,signed_amount\n2024-02-29,+0.01'}),/closing balance: 0.00/);
 assert.match(tool.run({...base,count:'0',data:'posted_date,signed_amount\n'}),/In-period transaction rows: 0; outside period: 0/);
 assert.throws(()=>tool.run({...base,start:'2023-02-29'}),/valid YYYY-MM-DD/);
});
test('does not silently skip a malformed amount or day, even outside the window',()=>{
 for(const row of ['2027-01-01,1e2','2026-12-09,"10\n"','2026-12-00,1','2026-12-09,"1,200"','2026-12-09,1.001'])
  assert.throws(()=>tool.validateCsvFile('data','posted_date,signed_amount\n'+row),/CSV line 2/);
 assert.throws(()=>tool.validateCsvFile('data','posted_date,signed_amount,POSTED_DATE\n2026-12-01,1,2026-12-01'),/Use one posted_date/);
 assert.throws(()=>tool.run({...sample,end:'2026-11-30'}),/chronological order/);
});
test('separate deposit and withdrawal columns reproduce the signed movement',()=>{
 const input={...sample,data:tool.splitSample};
 assert.equal(tool.run(input),tool.expected);
 assert.equal(tool.normalizeExample('data',tool.splitSample+'\n'),sample.data);
 assert.equal(tool.clearExamplePeersWhen('data',tool.splitSample),false);
 const optionalZero='withdrawal_amount,posted_date,memo,deposit_amount\n0.00,2026-12-04,private,10.30\n10.31,2026-12-05,private,0';
 assert.match(tool.run({...sample,data:optionalZero}),/In-period signed movement: -0.01/);
 for(const row of ['2026-12-06,1.00,2.00','2026-12-06,0,0','2026-12-06,-1,','2026-12-06,,+2.00'])
  assert.throws(()=>tool.validateCsvFile('data',tool.splitCsvHeader+'\n'+row),/CSV line 2/);
 for(const header of ['posted_date,deposit_amount','posted_date,signed_amount,deposit_amount,withdrawal_amount','posted_date,deposit_amount,deposit_amount,withdrawal_amount'])
  assert.throws(()=>tool.validateCsvFile('data',header),/Do not mix layouts/);
});
test('only exact in-period IDs group; repeat and contradiction findings never change the balance or export IDs',()=>{
 const data='posted_date,signed_amount,transaction_id,memo\n2026-12-05,1,00012,"private\ntext"\n2026-12-05,1,12,\n2026-12-05,1,00012,\n2026-12-05,1,Case,\n2026-12-05,1,case,\n2026-12-05,1,,\n2026-12-05,1,Conflict,\n2026-12-06,-1,Conflict,\n2027-01-01,1,00012,';
 const input={...sample,data,opening:'0',closing:'6',count:'8'};
 const output=tool.run(input);
 assert.match(output,/Computed minus statement closing balance: 0.00/);
 assert.match(output,/repeated ID groups: 2; with a conflicting date or amount: 1; rows missing ID: 1/);
 assert.doesNotMatch(output,/00012|[Cc]ase|private/);
 assert.equal(tool.reviewCsv(input),'csv_line,finding\r\n2,repeated_transaction_id\r\n5,repeated_transaction_id\r\n8,missing_transaction_id\r\n9,repeated_id_date_or_amount_conflict\r\n10,repeated_id_date_or_amount_conflict\r\n11,outside_statement_period\r\n');
 assert.throws(()=>tool.validateCsvFile('data','posted_date,signed_amount,transaction_id, TRANSACTION_ID'),/at most one transaction_id/);
});
test('the published fictional ID example retains all rows and is excluded from real-run attribution',()=>{
 assert.equal(tool.normalizeExample('data',tool.idSample+'\r\n'),sample.data);
 assert.equal(tool.clearExamplePeersWhen('data',tool.idSample),false);
 assert.match(tool.run({...sample,data:tool.idSample}),/closing balance: -18.90/);
 assert.match(tool.run({...sample,data:tool.idSample}),/repeated ID groups: 1; with a conflicting date or amount: 1; rows missing ID: 0/);
 const split={...sample,data:'transaction_id,posted_date,deposit_amount,withdrawal_amount\nP,2026-12-05,2,\nP,2026-12-05,,2'};
 assert.equal(tool.reviewCsv(split),'csv_line,finding\r\n2,repeated_id_date_or_amount_conflict\r\n3,repeated_id_date_or_amount_conflict\r\n');
});
