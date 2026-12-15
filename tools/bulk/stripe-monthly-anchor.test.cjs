'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-stripe-billing.js');
const tool=globalThis.KitPack.find(t=>t.id==='stripe-monthly-anchor-day-preview');
const {february,leap,april}=tool.quickDemos;
test('first different month, leap years and a too-short comparison',()=>{
 assert.match(tool.run(february),/First difference: 2027-03.[\s\S]*2027-03-30 \| 2027-03-31/);
 assert.match(tool.run(leap),/2028-02-28 \| 2028-02-29 \(clamped to month end\)/);
 assert.match(tool.run(april),/Same dates in this window only/);
 assert.match(tool.run({...april,months:'2'}),/First difference: 2027-05/);
 assert.match(tool.run({...april,compare:'30'}),/identical/);
 for(const input of [february,leap,april])assert(tool.isFictionalRun(input));
 assert(!tool.isFictionalRun({...april,months:'2'}));
});
test('comparison CSV keeps configured days and flags; lone schedule has blank right side',()=>{
 assert.equal(tool.reviewCsv(february).split('\r\n')[1],'2027-02,30,2027-02-28,true,31,2027-02-28,true,same');
 assert.equal(tool.reviewCsv({...leap,compare:''}).split('\r\n')[1],'2028-02,28,2028-02-28,false,,,,');
 assert.equal(tool.run({start:'2028-01',day:'31',months:'4'}),tool.expected);
 for(const compare of ['-1','32','1.5','=1+1'])assert.throws(()=>tool.reviewCsv({...april,compare}),/Second anchor/);
 assert.throws(()=>tool.run({...february,start:'9999-12'}),/year 9999/);
});
test('Gregorian century boundaries remain fixed for every anchor day',()=>{
 for(const year of [1900,2000,2100,2400]){
  const last=year%400===0?29:28;
  for(let day=1;day<=31;day++){
   const [,feb,mar]=tool.reviewCsv({start:year+'-02',day,months:2,compare:31}).split('\r\n');
   assert.equal(feb.split(',')[2],year+'-02-'+String(Math.min(day,last)).padStart(2,'0'));
   assert.equal(mar.split(',')[2],year+'-03-'+String(day).padStart(2,'0'));
  }
 }
});
