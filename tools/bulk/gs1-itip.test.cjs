'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-gs1-logistics.js');
const tool=KitPack.find(t=>t.id==='gs1-itip-piece-coverage-review');
const {complete,conflict,repeated}=tool.quickDemos;
const header='piece,total,issue,line,first_line\r\n';
test('consecutive piece numbers do not override declared totals',()=>{
 for(const check of [tool.run,tool.reviewCsv]){
  assert.throws(()=>check(conflict),/Line 2.*line 1 \(total 3 vs 2\)/);
  assert.throws(()=>check({pieces:'\n'+conflict.pieces.replace('\n','\n\n')}),/Line 4.*line 2/);
  assert.throws(()=>check({pieces:complete.pieces.replace('00012345678905','09506000134352')}),e=>/GTIN differs/.test(e.message)&&!/\d{14}/.test(e.message));
 }
 assert.equal(tool.reviewCsv(complete),header);
});
test('report preserves physical lines without raw label data',()=>{
 assert.equal(tool.reviewCsv(repeated),header+'3,3,repeated,3,2\r\n2,3,missing,,\r\n');
 const pieces='\r\n'+repeated.pieces.replaceAll('(8006)','8006').replaceAll('\n','\r\n\r\n');
 assert.equal(tool.reviewCsv({pieces}),header+'3,3,repeated,6,4\r\n2,3,missing,,\r\n');
 assert(tool.isFictionalRun({pieces}));
 assert(!tool.isFictionalRun({pieces:pieces.split('\r\n')[1]}));
});
test('one complete field per line, no guessing at extra AIs or missing leading zeros',()=>{
 for(const pieces of ['000123456789050102','800600012345678905010210XYZ','8006000123456789050001','8006000123456789040101','(8006)000123456789059998','8006000123456789050101\n=1+1'])
  assert.throws(()=>tool.reviewCsv({pieces}));
 assert.match(tool.run({pieces:'8006000123456789059999'}),/1 of 99 pieces/);
});
