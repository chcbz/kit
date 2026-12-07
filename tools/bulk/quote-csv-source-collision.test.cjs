'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-csv-delivery-handoff.js');
const get=id=>globalThis.KitPack.find(t=>t.id===id);
const tool=get('quote-csv-source-collision-review'),old=get('csvw-composite-primary-key-duplicates');
const sample=Object.fromEntries(tool.fields.map(([k,,v])=>[k,v]));
test('same source repeat and same wording across books are independent flags',()=>{
 assert.equal(tool.run(sample),tool.expected);
 assert.equal(old.run({format:'comma',columns:'quote',rows:sample.data}).includes('2–3, 4–5, 6–7'),true);
 assert.match(old.run({format:'comma',columns:'book\nauthor\nquote',rows:sample.data}),/Duplicate key at physical lines: 2–3, 6–7/);
 assert.match(tool.reviewCsv(sample),/4,5,2,across_sources\r\n6,7,2,across_sources\r\n6,7,2,within_source/);
 assert.doesNotMatch(tool.reviewCsv(sample),/Keep the comma|North Notes|Example Author|B-01/);
});
test('exact stable ID separates editions with the same title and author',()=>{
 const data='book,author,source_id,quote\nX,Y,001,Same\nX,Y,1,Same\nX,Y,001,same';
 const input={data,source:'source-id',delimiter:'comma'};
 assert.match(tool.run(input),/Within-source repeat groups: 0. Wording groups across known sources: 1/);
 assert.match(tool.run({...input,source:'book-author'}),/Within-source repeat groups: 1. Wording groups across known sources: 0/);
});
test('unknown source is never treated as another identified source',()=>{
 const data='source_id\tquote\n\tSame\nQ\tSame\nR\t  ';
 const input={data,source:'source-id',delimiter:'tab'};
 assert.match(tool.run(input),/Across|across known sources: 0/);
 assert.match(tool.reviewCsv(input),/2,2,,source_unknown\r\n4,4,,blank_quote/);
});
test('wrong-width rows and repeated input headers fail closed; demo CRLF and BOM excluded',()=>{
 assert.equal(tool.isFictionalRun({data:'\ufeff'+sample.data.replaceAll('\n','\r\n')+'\r\n'}),true);
 assert.throws(()=>tool.run({...sample,data:'book,author,quote\nB,A'}),/field count/);
 assert.throws(()=>tool.run({...sample,data:'book,author,quote,quote\nB,A,U,V'}),/exactly one quote/);
});
