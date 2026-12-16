'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{readFileSync}=require('node:fs'),vm=require('node:vm');
const tools=vm.runInNewContext(readFileSync(__dirname+'/free-commerce.js','utf8')+';KitPack');
const t=tools.find(v=>v.id==='supplier-ap-balance-bridge-review');
const sample=readFileSync(__dirname+'/../../public/receipt-gap-review/fictional-supplier-ap-balance-bridge.csv','utf8');
const run=rows=>t.run({rows});
test('the published worksheet reproduces both roll-forwards and two offset gross differences',()=>{
  assert.equal(run(sample),t.expected);
  assert.equal(run(sample.replaceAll(',1000.00,1000.00,0.00',',,1000.00,')),t.expected);
});
test('flags stale or unreadable worksheet calculations without relying on or disclosing them',()=>{
  const rows=sample.replace('30.00,90.00,0.00,1000.00,1000.00,0.00','30.00,90.00,0.00,987.65,1000.00,private');
  const result=run(rows);
  assert.match(result,/Supplier statement roll-forward: matches its reported close/);
  assert.match(result,/CSV data row 1: calculated_closing does not match recomputation/);
  assert.match(result,/CSV data row 1: calculated_minus_reported unreadable/);
  assert.doesNotMatch(result,/987\.65|private/);
  assert.equal(t.isFictionalRun({rows}),true);
});
test('checks negative residuals and 13-digit recomputations exactly',()=>{
  const header=sample.split('\n')[0].trimEnd();
  const rows=header+'\nsupplier_statement,USD,999999999999,999999999999,0,0,0,1999999999998,0,1999999999998'+
    '\nap_ledger,USD,0,0,2,0,0,-2,0,-2';
  const result=run(rows);
  assert.doesNotMatch(result,/recomputation|unreadable/);
  assert.equal((result.match(/does not match its reported close/g)||[]).length,2);
});
test('separates an incorrect within-source calculation from cross-source opening and closing changes',()=>{
  const rows=sample.replace('ap_ledger,USD,1000.00','ap_ledger,USD,990.00').replace(',0.00,1000.00,1000.00,0.00\n',',0.00,1000.00,1001.00,0.00\n');
  assert.match(run(rows),/does not match its reported close[\s\S]+opening balance[\s\S]+reported closing balance/);
});
test('rejects malformed, missing, mixed currency, and signed gross amounts',()=>{
  for(const rows of [sample.replace('ap_ledger','supplier_statement'),sample.replace('ap_ledger,USD','ap_ledger,EUR'),sample.replace(',30.00,',',,'),sample.replace(',30.00,',',-30.00,'),sample.replace(',30.00,',',30.111,')]){
    assert.throws(()=>run(rows));assert.equal(t.isFictionalRun({rows}),false);
  }
});
test('quotes, order, line endings and redundant decimals do not turn the demo into real usage',()=>{
  const [h,a,b]=sample.trimEnd().split('\n').map(row=>row.replace(/\r$/,''));
  assert.equal(t.isFictionalRun({rows:'\uFEFF'+[h,b,a].map(row=>row.split(',').map(v=>'"'+v.replace(/\.00$/,'')+'"').join(',')).join('\r\n')}),true);
  assert.equal(t.isFictionalRun({rows:sample.replace(',30.00,',',31.00,')}),false);
});

test('reversed sources, equal closes and different gross amounts preserve direction',()=>{
  const {bridgeOffset,bridgeAligned,bridgeStale}=t.quickDemos;
  const [h,a,b]=bridgeOffset.rows.split('\n');
  const fields='between_sources,credits_gross,supplier_higher\r\nbetween_sources,payments_gross,ap_higher\r\n';
  assert.equal(t.reviewCsv({rows:[h,b,a].join('\n')}),'scope,field,finding\r\n'+fields);
  assert.match(run(bridgeOffset.rows),/differences offset/);
  assert.doesNotMatch(run(bridgeAligned.rows),/differences offset/);
  assert.equal(t.reviewCsv(bridgeAligned),'scope,field,finding\r\n');
  assert.equal(t.reviewCsv(bridgeStale),'scope,field,finding\r\nsupplier_statement,calculated_closing,stale_calculation\r\nsupplier_statement,calculated_minus_reported,stale_calculation\r\n'+fields);
  for(const input of Object.values(t.quickDemos))assert.equal(t.isFictionalRun(input),true);
});
test('one-cent mismatches and unreadable saved cells are redacted',()=>{
  const rows=t.quickDemos.bridgeAligned.rows.replace('1000.00,1000.00,0.00','private,1000.01,').replace(/1000.00,1000.00,0.00$/,'1000.00,999.99,');
  const csv=t.reviewCsv({rows});
  assert.match(csv,/supplier_statement,reported_closing,computed_lower/);
  assert.match(csv,/ap_ledger,reported_closing,computed_higher/);
  assert.match(csv,/supplier_statement,calculated_closing,unreadable/);
  assert.doesNotMatch(csv+run(rows),/private|USD|999|1000|differences offset/);
});
