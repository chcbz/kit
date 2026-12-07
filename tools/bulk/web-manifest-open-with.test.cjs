'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
require('./free-web-manifest-handoff.js');
const tool=globalThis.KitPack.find(x=>x.id==='web-manifest-open-with-extension-drift');
const run=(manifest,picker)=>tool.run({data:JSON.stringify(manifest),picker});
test('fictional example and normalized extension sets from multiple handlers',()=>{
 assert.equal(tool.run(Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]))),tool.expected);
 const result=run({file_handlers:[{action:'/secret',accept:{'text/csv':['.CSV','.csv']}},
  {accept:{'application/data':['.graph.xml','.csv']}}]},' .Csv, .GRAPH.XML , image/* ');
 assert.match(result,/Shared \(2\): \.csv, \.graph\.xml\./);
 assert.match(result,/Picker only \(0\): none.[\s\S]*Manifest only \(0\): none./);
 assert.doesNotMatch(result,/secret|image\/\*/);
});
test('absent member, MIME-only lists, and invalid declarations are not silently treated as a match',()=>{
 assert.match(run({},'.CSV,text/plain'),/No file_handlers member.[\s\S]*Picker only \(1\): \.csv./);
 assert.throws(()=>run({},'text/plain,image/*'),/No explicit picker extensions/);
 assert.throws(()=>run({},'accept=".csv"'),/without HTML quotes/);
 assert.throws(()=>run({file_handlers:{}},'.csv'),/must be an array/);
 assert.throws(()=>run({file_handlers:[{accept:{'text/csv':'.csv'}}]},'.csv'),/extension arrays/);
 assert.throws(()=>run({file_handlers:[{accept:{'text/csv':['.csv\n']}}]},'.csv'),/unsupported extension/);
});
