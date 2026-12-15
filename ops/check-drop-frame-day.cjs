'use strict';
const assert=require('node:assert/strict'),index=require('../tools/bulk/drop-frame-input.js');
require('../tools/bulk/media.js');
const df=globalThis.KitPack.find(t=>t.id==='drop-frame-slate');
const digits=Array.from({length:60},(_,n)=>String(n).padStart(2,'0'));
let actual=0,invalid=0;
for(let h=0;h<24;h++)for(let m=0;m<60;m++)for(let s=0;s<60;s++){
 const clock=digits[h]+':'+digits[m]+':'+digits[s]+';';
 for(let f=0;f<30;f++){
  const label=clock+digits[f];
  if(m%10&&s===0&&f<2){assert.throws(()=>index(label),/skips/);invalid++;continue;}
  assert.equal(index(label),actual);
  assert.equal(df.run({frame:String(actual)}),label);
  actual++;
 }
}
assert.equal(actual,2589408);assert.equal(invalid,2592);
for(const label of ['24:00:00;00','00:60:00;00','00:00:60;00','00:00:00;30','00:00:00:00','1:00:00;00'])
 assert.throws(()=>index(label),/HH:MM/);
console.log(actual,'valid labels round-trip;',invalid,'skipped labels rejected');
