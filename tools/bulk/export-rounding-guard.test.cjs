'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-invoice-readback.js');
const t=KitPack.find(item=>item.id==='export-rounding-adjustment-guard');
const input=Object.fromEntries(t.fields.map(([k,,v])=>[k,v]));
const header='input_tsv_line,issue_code\r\n';
const review=(data,total='100.00',limit='0.05')=>({data:'kind\tamount\n'+data,total,limit});
test('a total can add up even when the adjustment and the unadjusted residual exceed the threshold',()=>{
 assert.equal(t.run(input),t.expected);
 assert.equal(t.reviewCsv(input),header+'4,adjustment_row_above_limit\r\n,unadjusted_residual_above_limit\r\n,absolute_adjustments_above_limit\r\n');
});
test('opposite adjustments do not cancel the absolute total or physical positions',()=>{
 const x=review('line\t100\r\n\r\nrounding\t-20\r\nrounding\t20');
 assert.match(t.run(x),/Rounding net: 0.00; sum of absolute rounding rows: 40.00/);
 assert.equal(t.reviewCsv(x),header+'4,adjustment_row_above_limit\r\n5,adjustment_row_above_limit\r\n,absolute_adjustments_above_limit\r\n');
});
test('the limit is inclusive, but the reported total must still add up exactly',()=>{
 assert.equal(t.reviewCsv(review('line\t100\nrounding\t-0.05','99.95')),header);
 assert.equal(t.reviewCsv(review('line\t100\nrounding\t-0.05','99.96')),header+',export_total_mismatch\r\n');
 assert.equal(t.reviewCsv(review('line\t100\nrounding\t0.03\nrounding\t-0.03')),header+',absolute_adjustments_above_limit\r\n');
 assert.equal(t.reviewCsv(review('line\t99999999999999.98\nrounding\t0.01','99999999999999.99','0.01')),header);
});
test('unknown kinds, currencies, fractions of a cent, missing lines and unknown limits do not silently pass',()=>{
 for(const data of ['other\t10','line\tUSD 10','line\t10.001','rounding\t1'])assert.throws(()=>t.run(review(data)));
 assert.throws(()=>t.run({...input,limit:''}),/Rounding limit/);
 assert.throws(()=>t.run({...input,limit:'-0.01'}),/nonnegative/);
 assert.throws(()=>t.run({...input,data:'\n'+input.data}),/header on line 1/);
});
test('a change in policy limit alone does not count the fictional example as real',()=>{
 assert.equal(t.isFictionalRun({...input,total:'200.0',limit:'2.00',data:'\uFEFF'+input.data.replaceAll('\n','\r\n')}),true);
 assert.equal(t.isFictionalRun({...input,data:input.data.replace('120.00','130.00')}),false);
});
