'use strict';
const test=require('node:test'),a=require('node:assert/strict');
require('./free-catalog-product-gallery.js');
const g=globalThis.KitPack[0];
require('./free-catalog-shared-link-variants.js');
const u=globalThis.KitPack[0];
test('pair by SKU across reordered captures without exposing refs',()=>{
 const x=g.quickDemos.swapCovers;
 a.match(g.run(x),/Approved records 1 and 2: featured references exchanged in observed records 2 and 1/);
 a.doesNotMatch(g.run(x)+g.reviewCsv(x),/blue|red\.jpg/);
 a.equal(g.reviewCsv(x).match(/featured_differs/g).length,2);
 a.ok(g.isFictionalRun(x));
 a.doesNotMatch(g.run(g.quickDemos.reusedCover),/exchanged/);
 const extra={sku:'extra',featured:'blue.jpg',gallery:[]};
 for(const k of ['approved','observed'])a.doesNotMatch(g.run({...x,[k]:JSON.stringify([...JSON.parse(x[k]),extra])}),/exchanged/);
});
test('do not infer a pair from a rotation or null cover',()=>{
 const rows=refs=>JSON.stringify(refs.map((featured,i)=>({sku:String(i),featured,gallery:[]})));
 for(const refs of [['a','b','c'],[null,'a']])
  a.doesNotMatch(g.run({approved:rows(refs),observed:rows([...refs.slice(1),refs[0]])}),/exchanged/);
});
test('lossy keys never change exact CSV matches or reveal values',()=>{
 for(const [key,x] of Object.entries(u.quickDemos)){
  a.ok(u.isFictionalRun(x));
  a.match(u.run(x),key==='pathKeys'?/fragments: 0/:/Lines 2, 3: 2 exact URLs, 2 distinct nonblank keys/);
  a.doesNotMatch(u.run(x),/example.invalid|blue|variant=7/);
  a.equal(u.reviewCsv(x).trim().split('\n').length,1);
 }
 const source=u.quickDemos.queryKeys.source.replace('?variant=7','%3Fvariant=7');
 a.match(u.run({source}),/fragments: 0/);
 a.equal(u.run({source:u.fields[0][2]}),u.expected);
});
