'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const suggest=require('./csv-identifier-heading-picker.js');
require('./free-csv-delivery-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='csv-identifier-roundtrip-review');
test('only one qualifying header dialect pair, including reordered fields',()=>{
 const options={comma:',',semicolon:';',tab:'\t'};
 for(const [delimiter,d] of Object.entries(options))for(const [afterDelimiter,e] of Object.entries(options)){
  const data={before:'key'+d+'code\nA'+d+'001',after:'code'+e+'key\n1'+e+'A'};
  assert.deepEqual(suggest(tool,data),{delimiter,afterDelimiter});
 }
 assert.deepEqual(suggest(tool,{before:'"key;part";code',after:'code,key;part'}),{delimiter:'semicolon',afterDelimiter:'comma'});
});
test('do not guess when headers are ambiguous, duplicated, broken or have only one match',()=>{
 for(const header of ['a,b,c;d;e','id,id,code','"broken,key','x','key,code\0'])
  assert.equal(suggest(tool,{before:header,after:header}),null);
});
