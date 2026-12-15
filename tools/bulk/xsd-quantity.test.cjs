'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-xml-schema-handoff.js');
const t=globalThis.KitPack.find(x=>x.id==='xsd-decimal-digit-facet-review');
test('decimal digit outcomes agree with the three quantity controls',()=>{
 for(const [key,expected] of [['integerTooLong','4,0,3,0,ok,exceeded,fits'],['integerFits','3,0,3,0,ok,fits,fits'],['fractionFails','3,1,3,0,ok,fits,exceeded']]){
  const input=t.quickDemos[key];
  assert.equal(t.reviewCsv(input).split('\r\n')[1],expected);
  assert.equal(t.isFictionalRun(input),true);
 }
});
test('export omits the decimal, distinguishes invalid schema limits and omitted limits',()=>{
 const x={value:'-00123.4560',total:'',fraction:'2'};
 assert.equal(t.reviewCsv(x).split('\r\n')[1],'6,3,,2,ok,not_set,exceeded');
 assert.equal(t.reviewCsv({value:'0',total:'1',fraction:'2'}).split('\r\n')[1],'1,0,1,2,invalid,fits,fits');
 assert.throws(()=>t.reviewCsv({...x,value:'1e3'}));
 assert.equal(t.isFictionalRun(x),false);
});
