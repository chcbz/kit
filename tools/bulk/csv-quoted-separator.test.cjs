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
test('commas in TSV values do not change the chosen delimiter or exported rows',()=>{
 for(const eol of ['\n','\r\n','\r']){
  const input={data:['sku\tstyle\ttag','A,one\tblue,red\tprivate','B,two\tblue,red\tother'].join(eol),delimiter:'comma'};
  assert.ok(t.isFictionalRun(input));
  assert.match(t.run(input),/Tab gives 3 fields in each of 3 logical records.*Confirm the separator/);
  assert.doesNotMatch(t.run(input),/private|style|blue/);
  assert.match(t.reviewCsv(input),/2,2,2,1,3,too_many_fields/);
  assert.doesNotMatch(t.run({...input,wanted:'2'}),/Tab gives/);
  assert.equal(t.run({...input,delimiter:'tab'}),'Logical records: 3. Expected fields: 3. Records with different width: 0.');
  const tie={...input,data:'sku,name\tstyle,color\ttag'+eol+input.data.split(eol).slice(1).join(eol)};
  assert.ok(t.isFictionalRun(tie));
  for(const delimiter of ['comma','tab']){
   assert.match(t.run({...tie,delimiter}),/Multiple separators fit this width/);
   assert.equal(t.reviewCsv({...tie,delimiter}).trim().split('\n').length,1);
  }
 }
});
test('compare quote-aware widths with raw splitting without reporting valid cells as errors',()=>{
 const {taskQuoted:q,taskUnquoted:u}=t.quickDemos;
 assert.ok(t.isFictionalRun(q)&&t.isFictionalRun(u));
 assert.match(t.run(q),/different width: 0\.[\s\S]*record 2 \(line 2\). Parsed fields: 5; splitting on every separator gives 6/);
 assert.equal(t.reviewCsv(q).trim().split('\n').length,1);
 assert.match(t.reviewCsv(u),/2,2,2,5,6,too_many_fields/);
 assert.doesNotMatch(t.run(u),/splitting/);
 for(const [delimiter,sep] of [['comma',','],['semicolon',';'],['tab','\t']]){
  for(const eol of ['\r','\n','\r\n']){
   const data='\ufeff'+['a,b','"x,y','z",2','"secret,""c"",d",3','4,"e,f"'].join(eol).replaceAll(',',sep);
   const text=t.run({data,delimiter});
   assert.match(text,/quoted separators: 2\. First: record 3 \(line 4\). Parsed fields: 2; splitting on every separator gives 4/);
   assert.doesNotMatch(text,/secret/);
   assert.throws(()=>t.run({data:data.slice(0,-1),delimiter}),/not closed/);
  }
 }
});
