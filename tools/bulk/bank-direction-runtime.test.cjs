'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const {directionId,directionRuntime}=require('../../ops/csv-header-runtime.cjs');
const source=fs.readFileSync(__dirname+'/free-csv-delivery-handoff.js','utf8');
function load(code){
 const scope={};vm.runInNewContext(code,scope);
 return scope.KitPack;
}
test('signed and unsigned files agree; mismatched convention exposes only positions',()=>{
 const full=load(source).find(t=>t.id===directionId),single=load(directionRuntime(source));
 assert.equal(single.length,1);
 const t=single[0],d=t.quickDemos;
 assert.equal(JSON.stringify(t),JSON.stringify(full));
 for(const input of Object.values(d)){
  assert.equal(t.run(input),full.run(input));
  assert.equal(t.reviewCsv(input),full.reviewCsv(input));
  assert.ok(t.isFictionalRun({...input,data:input.data.replace(/\n/g,'\r\n')+'\r\n'}));
 }
 assert.equal(t.run(d.directionUnsigned),t.expected);
 assert.match(t.run(d.directionSigned),/Signed net: \+1157\.67/);
 assert.match(t.run(d.directionConflict),/Net withheld/);
 assert.equal(t.reviewCsv(d.directionConflict),'source_record,start_line,end_line,issue\r\n2,2,3,conflicting_sign\r\n');
 const custom={...d.directionSigned,data:d.directionSigned.data.replace('42,33','42,34')};
 assert(!t.isFictionalRun(custom));
 assert.match(t.run(custom),/Signed net: \+1157\.66/);
 assert.match(t.reviewCsv({...custom,mode:'magnitude'}),/2,2,3,signed_magnitude/);
});
