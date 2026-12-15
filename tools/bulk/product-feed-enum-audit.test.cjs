const test=require('node:test');
const assert=require('node:assert/strict');
require('./commerce.js');
const tool=KitPack.find(x=>x.id==='product-feed-enum-audit');
const args=(...rows)=>({csv:['id,condition,availability,availability_date',...rows].join('\n')});
const run=(...rows)=>tool.run(args(...rows));

test('accepts literal UTC and both signed-offset notations, including a leap day',()=>{
 assert.equal(run('A,new,preorder,2028-02-29T09:00Z','B,used,backorder,2027-03-01T09:30-0500','C,new,in_stock,','D,new,backorder,2027-03-01T09:30+05:30'),
  'No flags in the supported fields. Feed approval not checked.');
});
test('a blank condition is not an automatic error; distinguish date-only from an invalid date',()=>{
 assert.equal(run('A,,in_stock,'),'No flags in the supported fields. Feed approval not checked.');
 assert.match(run('B,,backorder,2028-02-29'),/date only: confirm/);
 assert.match(run('B,,backorder,2027-02-29'),/invalid availability date/);
});
test('findings CSV includes only positions, field names and issue codes',()=>{
 const header='data_row,field,issue\r\n';
 assert.equal(tool.reviewCsv(args('=PRIVATE,mint,backorder,','other,,preorder,2028-02-29')),header+
  '1,condition,unsupported_condition\r\n1,availability_date,missing_date\r\n2,availability_date,timezone_not_explicit\r\n');
 assert.equal(tool.reviewCsv(args('ok,,in_stock,')),header);
});
test('separates missing date, bad calendar date and bad timestamp syntax by row',()=>{
 const out=run('A,new,preorder,','A,new,backorder,2027-02-29T12:00Z','C,mint,preorder,2027-01-01T24:00Z','D,new,in_stock,not-a-date');
 assert.match(out,/Data row 1 · "A": missing availability date/);
 assert.match(out,/Data row 2 · "A": invalid availability date/);
 assert.match(out,/Data row 3 · "C": invalid condition; invalid availability date/);
 assert.match(out,/Data row 4 · "D": invalid availability date/);
});

test('condition case controls preserve a blank final availability date',()=>{
 const {capitalNew,lowerNew}=tool.quickDemos;
 assert.equal(tool.run(capitalNew),'Data row 1 · "SAMPLE-7": invalid condition');
 assert.equal(tool.run(lowerNew),'No flags in the supported fields. Feed approval not checked.');
 assert(tool.isFictionalRun(capitalNew));assert(tool.isFictionalRun(lowerNew));
});
