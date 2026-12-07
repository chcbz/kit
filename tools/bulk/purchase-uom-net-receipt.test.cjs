'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-purchase-uom-receipt.js');
const [tool]=KitPack,rows=tool.fields[0][2],head=rows.split('\n')[0];
const run=text=>tool.run({rows:head+'\n'+text});
test('normalize the quantity debit before comparing; agreement is not payment approval',()=>{
 assert.equal(tool.run({rows}),tool.expected);
 assert.match(tool.run({rows:tool.control}),/Net billed and net accepted agree on quantity/);
 assert.match(run('bill\t1\t10\ndebit\t5\t1\nreceipt\t2\t3\nreturn\t1\t1'),/Net billed: 5[\s\S]*Accepted receipts: 6[\s\S]*Physical returns: 1[\s\S]*agree on quantity/);
});
test('missing receipt is unknown, not zero, and physical returns alone are not a receipt',()=>{
 const result=run('bill\t1\t10\ndebit\t5\t1\nreturn\t1\t1');
 assert.match(result,/Receipt evidence not supplied/);
 assert.doesNotMatch(result,/Net accepted:|exceeds/);
 assert.throws(()=>run('bill\t1\t1\nreceipt\t0\t1\nreturn\t1\t1'),/confirmed zero/);
});
test('reject invalid factor and mixed scope; prevent negative reconciled quantities',()=>{
 assert.match(run('bill\t1\t1\ndebit\t2\t1'),/Stop: quantity debit notes exceed/);
 assert.match(run('bill\t1\t1\nreceipt\t1\t1\nreturn\t2\t1'),/Stop: physical returns exceed/);
 for(const body of ['bill\t1\t0','bill\t1e2\t1','bill\t1\t1\nreceipt\t0\t1\nreceipt\t2\t1','bill\t1\t1\nbill\t2\t1','bill\t-1\t1','bill\t1\t1\nreceipt\t0\t2\nreceipt\t0\t1','bill\t1\t1\nprice-credit\t1\t1'])
  assert.throws(()=>run(body));
});
test('maintains exact product precision and excludes both supplied fixtures from usage events',()=>{
 assert.match(run('bill\t0.000001\t0.000001\nreceipt\t0\t1'),/0\.000000000001 base units/);
 assert.match(run('bill\t999999999999.999999\t1\nreceipt\t100\t1'),/999999999899\.999999/);
 assert.match(run('bill\t1\t1\nreceipt\t2\t1'),/Net accepted exceeds net billed by 1/);
 for(const text of [rows,tool.control])assert(tool.isFictionalRun({rows:'\uFEFF'+text.replaceAll('\n','\r\n')+'\r\n'}));
 assert(!tool.isFictionalRun({rows:rows.replace('5','4')}));
});
test('read comma CSV and quoted Excel exports without mixing separators or misreading decimal commas',()=>{
 assert.equal(tool.run({rows:'\uFEFF'+tool.csvDemo+'\r\n'}),tool.expected);
 assert.equal(tool.isFictionalRun({rows:tool.csvDemo}),true);
 assert.equal(tool.isFictionalRun({rows:tool.control.replaceAll('\t',',')}),true);
 assert.match(tool.run({rows:'event,qty,base_per_unit\nbill,"2.5",4\nreceipt,5,1'}),/Net billed exceeds net accepted by 5/);
 for(const rows of [
  'event;qty;base_per_unit\nbill;1;10','event,qty,base_per_unit\nbill\t1\t10',
  'event,qty,base_per_unit\nbill,"1,5",10','event,qty,base_per_unit\nbill,"1,10',
  'event,qty,base_per_unit\nbill,"1" ,"10"','event,qty,base_per_unit\nbill,1,10,'
 ])assert.throws(()=>tool.run({rows}));
});
