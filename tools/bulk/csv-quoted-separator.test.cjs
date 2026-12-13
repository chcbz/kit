'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('./free-csv-delivery-handoff.js'),'utf8');
const t=vm.runInNewContext(source+';KitPack',{TextEncoder,TextDecoder,URL}).find(x=>x.id==='csv-logical-record-width-review');
test('quoted punctuation in the heading or body does not select a different separator',()=>{
 for(const key of ['quotedHeading','quotedMemo']){
  const demo=t.quickDemos[key];
  for(const newline of ['\n','\r','\r\n']){
   const input={...demo,data:'\ufeff'+demo.data.replaceAll('\n',newline)+newline};
   assert.ok(t.isFictionalRun(input));
   assert.equal(t.run(input),'Logical records: 3. Expected fields: '+input.wanted+'. Records with different width: 0.');
   const wrong={...input,delimiter:'semicolon'};
   for(const method of ['run','reviewCsv']){
    assert.throws(()=>t[method](wrong),error=>{
     assert.match(error.message,/Physical line 2: .*Comma gives [23] fields in each of 3 logical records/);
     assert.doesNotMatch(error.message,/region|weigh/);
     return true;
    });
   }
   assert.equal(wrong.delimiter,'semicolon');
  }
 }
});
test('the alternative requires complete consistent records matching the requested count',()=>{
 for(const input of [{data:'x,"y"'},{data:'x,"y"\n1,2,3'},{data:'x,"y"\n1,2',wanted:3},{data:'x,"y\n1,2'}]){
  assert.throws(()=>t.run({...input,delimiter:'semicolon'}),e=>e.message.startsWith('Physical line')&&!e.message.includes(' gives '));
 }
 for(const [sep,label] of [[';','Semicolon'],['\t','Tab']]){
  assert.throws(()=>t.run({data:'x'+sep+'"y"\n1'+sep+'2',delimiter:'comma'}),new RegExp(label+' gives 2 fields in each of 2 logical records'));
 }
 const control={delimiter:'comma',data:'id,memo\n1,"note;\ncontinued"\n2,ok,extra'};
 assert.match(t.run(control),/Record 3 \(physical line 4\): 3 fields/);
 assert.match(t.reviewCsv(control),/3,4,4,2,3,too_many_fields/);
});
