'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-sheet-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='excel-export-sheet-capacity-split');
const rows=input=>tool.reviewCsv(input).trim().split('\r\n').slice(1);
test('XFD with one repeated header; over-wide exports never produce a plan',()=>{
 const {lastColumn,oneOver}=tool.quickDemos;
 assert.deepEqual(rows(lastColumn),['plan,1,1,1,1048575,1,1048575,16384','plan,2,2,1048576,1048576,1,1,16384']);
 assert.deepEqual(rows(oneOver),['column_overflow,,,,,1,,16385']);
 assert.ok(tool.isFictionalRun(lastColumn)&&tool.isFictionalRun(oneOver));
 assert.ok(!tool.isFictionalRun({...oneOver,count:'3'}));
 assert.deepEqual(rows({...lastColumn,count:'0'}),['empty,1,1,,,1,0,16384']);
 assert.throws(()=>rows({...lastColumn,headers:'1048576'}),/leave room/);
});
test('ranges partition all records without gaps or fabricated rows, including grouped plans',()=>{
 for(const h of [0,1,2,1048575])for(const n of [1,10000,10001,1048576-h,2*(1048576-h),999999999999]){
  let next=1,sheet=1;
  const lines=rows({count:String(n),headers:String(h),columns:'42'});
  assert.ok(lines.length<=10000);
  for(const line of lines){
   const [,lo,hi,a,b,header,size]=line.split(',').map(Number);
   assert.equal(a,next);assert.equal(lo,sheet);assert.equal(header,h);
   assert.equal(b-a+1,(hi-lo+1)*size);assert.ok(size>0&&size+h<=1048576);
   next=b+1;sheet=hi+1;
  }
  assert.equal(next,n+1);assert.equal(sheet-1,Math.ceil(n/(1048576-h)));
 }
});
