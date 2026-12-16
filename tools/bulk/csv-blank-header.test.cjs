'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('./free-csv-delivery-handoff.js'),'utf8');
const t=vm.runInNewContext(source+';KitPack',{TextEncoder,TextDecoder,URL}).find(x=>x.id==='csv-blank-record-count-review');
test('blank first record consumes the header only in header mode',()=>{
 const demo=t.quickDemos.blankHeader;
 for(const eol of ['\n','\r','\r\n']){
  const args={...demo,data:'\ufeff'+demo.data.replaceAll('\n',eol)+eol};
  assert.ok(t.isFictionalRun(args));
  assert.match(t.run(args),/without dropping any: 2\.[\s\S]*record 2 .*line 2\) as the header: 1 data row/);
  assert.equal(t.reviewCsv(args).split('\r\n')[1],'1,1,1,1,blank_header');
  assert.doesNotMatch(t.run({...args,header:'no'}),/Header warning/);
 }
});
test('keep quoted newlines, whitespace and empty fields distinct',()=>{
 for(const row of ['""',',',' ','"a\n\nb"'])assert.doesNotMatch(t.run({data:row+'\nx'}),/Header warning/);
 const data='\n\n"x\n\ny",qty\n\nz,4\n\na,5';
 assert.match(t.run({data}),/record 3 .*line 3\) as the header: 2 data rows/);
 assert.match(t.run({data:'\n\n'}),/no header candidate/);
 assert.ok(!t.isFictionalRun({data}));
});
