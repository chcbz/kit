'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'free-stripe-billing.js'),'utf8')+'\nglobalThis.KitPack')
  .find(t=>t.id==='stripe-balance-transaction-fee-tieout');
const fixture=()=>JSON.parse(tool.fields[0][2]);
test('a returned dispute principal does not indicate a fee refund and the altered net is flagged by position',()=>{
  const control=tool.quickDemos.disputeBalanceControl,altered=tool.quickDemos.disputeBalanceMismatch;
  assert.match(tool.run(control),/Records: 2; both checks agree: 2; findings: 0/);
  assert.match(tool.run(altered),/Records: 2; both checks agree: 1; findings: 1/);
  assert.equal(tool.reviewCsv(altered),'record_position,check,status,issue\r\n2,net,different,net_mismatch\r\n');
  const rows=JSON.parse(control.data);
  assert.equal(rows[0].net+rows[1].net,-1500);
  const same=JSON.stringify({object:'list',has_more:true,data:rows});
  assert.equal(tool.isFictionalRun({data:same}),true);
  assert.equal(tool.isFictionalRun(altered),true);
  rows[0].id='txn_Private';
  assert.equal(tool.isFictionalRun({data:JSON.stringify(rows)}),false);
});
test('Stripe balance ties out signed fee credits, reports independent checks and redacts the exceptions',()=>{
  const data=tool.fields[0][2],report=tool.run({data});
  assert.equal(report,tool.expected);
  assert.doesNotMatch(report,/txn_|USD|9680/);
  assert.equal(tool.reviewCsv({data}),'record_position,check,status,issue\r\n3,details,different,fee_details_mismatch\r\n4,net,different,net_mismatch\r\n4,details,unchecked,fee_details_missing\r\n');
  assert.equal(tool.normalizeExample('data',JSON.stringify({object:'list',has_more:true,data:fixture().map(row=>({...row,description:'extra metadata'}))})),tool.normalizeExample('data',data));
});
test('Stripe balance checks only provided records, uses exact integer intermediates, and refuses mixed currency fee details',()=>{
  const [first,refund]=fixture();
  first.net='9680';first.fee_details[0].currency='eur';
  const data=JSON.stringify({object:'list',has_more:true,data:[first,refund,{...refund},{object:'charge'},{
    ...fixture()[0],id:'txn_Large',amount:Number.MAX_SAFE_INTEGER,fee:0,net:Number.MAX_SAFE_INTEGER,
    fee_details:[{amount:Number.MAX_SAFE_INTEGER,currency:'usd'},{amount:9,currency:'usd'},{amount:-Number.MAX_SAFE_INTEGER,currency:'usd'},{amount:-9,currency:'usd'}]}]});
  const csv=tool.reviewCsv({data});
  assert.match(tool.run({data}),/both checks agree: 1[\s\S]*has_more=true/);
  assert.match(csv,/1,net,unchecked,invalid_amount_or_net\r\n1,details,unchecked,fee_detail_currency_mismatch/);
  assert.match(csv,/2,record,unchecked,duplicate_transaction\r\n3,record,unchecked,duplicate_transaction\r\n4,record,unchecked,invalid_balance_transaction/);
  assert.doesNotMatch(csv,/5,|txn_|usd|eur/);
  assert.throws(()=>tool.run({data:'{"object":"event"}'}),/1–100 Stripe Balance Transactions/);
  assert.throws(()=>tool.validateJsonFile('data','{"object":"list","data":[]}'),/boolean has_more/);
  assert.match(tool.run({data:JSON.stringify({...refund,fee_details:[]})}),/sum of supplied fee details/);
  assert.match(tool.run({data:JSON.stringify({...refund,fee_details:null})}),/missing or null/);
});

test('a reported zero fee cannot replace a missing breakdown',()=>{
  const {zeroFeeNull:n,zeroFeeEmpty:e}=tool.quickDemos;
  assert.deepEqual({...JSON.parse(n.data),fee_details:[]},JSON.parse(e.data));
  assert.match(tool.run(n),/both checks agree: 0; findings: 1/);
  assert.match(tool.reviewCsv(n),/1,details,unchecked,fee_details_missing/);
  assert.match(tool.run(e),/both checks agree: 1; findings: 0/);
  assert.equal(tool.reviewCsv(e),'record_position,check,status,issue\r\n');
  for(const x of [n,e])assert.equal(tool.isFictionalRun(x),true);
  const changed={data:JSON.stringify({...JSON.parse(e.data),net:699,fee:1})};
  assert.match(tool.reviewCsv(changed),/1,details,different,fee_details_mismatch/);
  assert.equal(tool.isFictionalRun(changed),false);
  const row=JSON.parse(e.data);delete row.fee_details;
  assert.equal(tool.reviewCsv({data:JSON.stringify(row)}),tool.reviewCsv(n));
});
