'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('./free-csv-delivery-handoff.js'),'utf8');
const {blankId,blankRuntime}=require('../../ops/csv-header-runtime.cjs');
const script=blankRuntime(source);
const [t]=vm.runInNewContext(script+';KitPack',{TextEncoder,TextDecoder,URL});
test('blank record projection preserves source totals and exports',()=>{
 const full=vm.runInNewContext(source+';KitPack',{TextEncoder,TextDecoder,URL}).find(x=>x.id===blankId);
 assert.equal(JSON.stringify(t),JSON.stringify(full));
 assert.ok(require('node:zlib').gzipSync(script).length<5000);
 for(const sample of Object.values(t.quickDemos)){
  assert.equal(t.run(sample),full.run(sample));
  assert.equal(t.reviewCsv(sample),full.reviewCsv(sample));
 }
});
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

test('optional source totals count logical records, not physical lines',()=>{
 const {shortExport,fullExport}=t.quickDemos;
 for(const d of [shortExport,fullExport])assert.ok(t.isFictionalRun(d));
 assert.match(t.run(shortExport),/1 fewer record\./);
 assert.match(t.run(fullExport),/Counts match.*cannot rule out/);
 assert.match(t.run({...shortExport,header:'no'}),/Counts match/);
 assert.match(t.run({...shortExport,sourceTotal:'0'}),/2 extra records/);
 for(const sourceTotal of ['-1','1.0','1e2','1,000','1000000000000000'])
   assert.throws(()=>t.run({...shortExport,sourceTotal}),/digits/);
 assert.doesNotMatch(t.run({...shortExport,sourceTotal:''}),/Source total/);
});
test('full 10k export checks the source count; oversized files do not return partial results',()=>{
 const data='id,note\r\n'+Array.from({length:10000},(_,i)=>i+',"a private line\r\nsecond line"\r\n').join('');
 t.validateCsvFile('data',data);
 const input={data,sourceTotal:'10003'};
 assert.match(t.run(input),/3 fewer records/);
 assert.doesNotMatch(t.reviewCsv(input),/private/);
 assert.match(t.run({data:'x\n'.repeat(25000)}),/without dropping any: 24999/);
 assert.throws(()=>t.run({data:'x\n'.repeat(25001)}),/25,000/);
 assert.throws(()=>t.run({data:'x'.repeat(1000001)}),/1,000,000/);
});
