'use strict';
const test=require('node:test'),a=require('node:assert/strict');
require('./free-csv-delivery-handoff.js');
const get=id=>KitPack.find(t=>t.id===id);
const balance=get('bank-statement-export-balance-tieout'),ids=get('bank-csv-transaction-id-overlap-check');
const defaults=t=>Object.fromEntries(t.fields.map(([k,,v])=>[k,v]));
test('sign candidates are alternatives in exact cents, not edits or CSV findings',()=>{
 const x={...defaults(balance),...balance.quickDemos.twoSigns};
 a.match(balance.run(x),/2 candidate row\(s\). CSV lines: 2, 4\./);
 a.equal(balance.reviewCsv(x),'csv_line,finding\r\n');
 a.equal(balance.normalizeExample('data',x.data),defaults(balance).data);
 for(const change of [{count:''},{count:'2'},{closing:'470.01'},{closing:'520.20'},{data:x.data+'\n2027-01-01,0'}])
  a.doesNotMatch(balance.run({...x,...change}),/candidate row/);
});
test('negative and split amounts retain physical lines after quoted newlines',()=>{
 const x={...defaults(balance),count:'2',closing:'510.01',data:'memo,posted_date,deposit_amount,withdrawal_amount\n"a\nb",2026-12-01,10,\nc,2026-12-03,,0.01'};
 a.match(balance.run(x),/1 candidate row\(s\). CSV lines: 4\./);
});
test('equal row totals hide swapped ID counts without exposing identifiers',()=>{
 const x={...defaults(ids),...ids.quickDemos.swapCounts};
 a.ok(ids.isFictionalRun(x));
 a.match(ids.run(x),/Group 1: prior 2, incoming 1.\nGroup 2: prior 1, incoming 2/);
 a.doesNotMatch(ids.run(x)+ids.reviewCsv(x),/TEST-/);
 a.doesNotMatch(ids.run({...x,incoming:'transaction_id\nTEST-A\nTEST-A\nTEST-B'}),/different row counts/);
 const y={...defaults(ids),...ids.quickDemos.checkAmounts};
 a.match(ids.run(y),/Group 4: prior 1, incoming 2/);
 a.match(ids.run(y),/skipped due to repeated ID 1/);
});
