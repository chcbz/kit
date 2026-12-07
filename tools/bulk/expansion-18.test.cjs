'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./exp-commerce.js');
const tools=new Map(globalThis.KitPack.map(t=>[t.id,t]));
const demo=t=>Object.fromEntries(t.fields.map(([key,,value])=>[key,value]));
test('variant image readback matches composite keys, not row order or URL normalization',()=>{
 const t=tools.get('shopify-variant-image-readback'),x=demo(t);
 assert.equal(t.run(x),t.expected);
 const [header,...rows]=x.plan.split('\n');
 assert.match(t.run({...x,observed:[header,...rows.reverse()].join('\n')}),/Exact assignment matches: 3\nFindings: 0/);
 const report=t.run({...x,observed:x.plan.replace('blue.jpg','blue.jpg?PRIVATE_SIGNATURE').replace('tea\t001','tea\t1')});
 assert.match(report,/variant image URL differs/);
 assert.match(report,/no variant with these keys/);
 assert.doesNotMatch(report,/PRIVATE_SIGNATURE|cdn\.example/);
});
test('variant image permits lengthy URLs but does not accept credentials, relative URLs or duplicate keys',()=>{
 const t=tools.get('shopify-variant-image-readback'),x=demo(t);
 const plan=x.plan.replace('blue.jpg','blue.jpg?k='+'a'.repeat(1000));
 assert.match(t.run({plan,observed:plan}),/Exact assignment matches: 3/);
 assert.throws(()=>t.run({...x,plan:x.plan.replace('https://cdn.example','https://user:secret@cdn.example')}),/without credentials/);
 assert.throws(()=>t.run({...x,plan:x.plan.replace('https://cdn.example/blue.jpg','/blue.jpg')}),/HTTP\(S\)/);
 assert.throws(()=>t.run({...x,plan:x.plan+'\ntee\tBLUE\t'}),/repeated product\/variant/);
});
test('native image CSV comparison skips gallery-only records and keeps original physical line numbers',()=>{
 const t=tools.get('shopify-variant-image-readback');
 const {plan,observed}=t.variantCsvDemo;
 assert.match(t.run({plan,observed}),/Gallery-only CSV records skipped: 1 approved, 1 readback/);
 assert.equal(t.normalizeExample('plan',plan),t.normalizeExample('plan',demo(t).plan));
 const updated='Handle,Option1 Value,Variant SKU,Variant Image,Image Src,Body (HTML)\r\n'
  +'tee,Blue,BLUE,https://cdn.example/green.jpg,,"Different\r\nline, report me only by position"\r\n'
  +'tee,,,,https://cdn.example/product.jpg,\r\n'
  +'tee,Green,GREEN,,,\r\n'
  +'tea,Default Title,001,,,\r\n'
  +'tee,Red,,https://cdn.example/red.jpg,https://cdn.example/gallery.jpg,';
 assert.match(t.run({plan,observed:updated}),/Readback line 7: missing product handle or SKU/);
 assert.equal(t.reviewCsv({plan,observed:updated}),'approved_line,readback_line,issue\r\n,7,unusable_identity\r\n2,2,image_differs\r\n3,5,missing_assignment\r\n');
});
test('native image CSV does not fill down keys or accept ambiguous image fields',()=>{
 const t=tools.get('shopify-variant-image-readback'),{plan,observed}=t.variantCsvDemo;
 assert.throws(()=>t.validateCsvFile('observed',observed.replace('Variant image URL','Image Src')),/expected one variant image/);
 assert.throws(()=>t.validateCsvFile('observed',observed+'\ntee,BLUE,,'),/repeated product\/variant/);
 assert.throws(()=>t.validateCsvFile('observed',observed+'\ntee,"BLUE"trailing,,'),/malformed quoted/);
 const result=t.run({plan,observed:observed.replace('tee,GREEN,',',GREEN,')});
 assert.match(result,/Readback line 3: missing product handle or SKU/);
 assert.match(result,/Approved line 3: no variant with these keys/);
 assert.doesNotMatch(result,/cdn\.example|GREEN/);
});
test('catalog readback compares decimals exactly, treats blank distinctly and does not compare currencies',()=>{
 const t=tools.get('shopify-catalog-fixed-price-readback'),x=demo(t);
 assert.equal(t.run(x),t.expected);
 const clean=t.run({...x,observed:x.plan.replace('24.95\t29.00','24.950000\t29')});
 assert.match(clean,/Exact price matches: 3/);
 const report=t.run({...x,observed:x.plan.replace('USD\t19.95\t','USD\t0\t').replace('EUR\t23.00','GBP\t1.00')});
 assert.match(report,/fixed price: expected 19\.95, found 0/);
 assert.match(report,/currency differs \(EUR vs GBP\); amounts not compared$/);
 assert.doesNotMatch(report,/found 1\.00/);
});
test('catalog readback distinguishes missing rows and orphan compare-at fields',()=>{
 const t=tools.get('shopify-catalog-fixed-price-readback'),x=demo(t);
 const [header,first]=x.plan.split('\n');
 const checked=t.run({...x,observed:header+'\n'+first.replace('\t24.95','\t')});
 assert.match(checked,/compare-at has no fixed price/);
 assert.match(checked,/no corresponding row in supplied readback/);
 assert.throws(()=>t.run({...x,plan:x.plan.replace('\t24.95','\t')}),/requires a fixed price/);
 assert.throws(()=>t.run({...x,plan:x.plan.replace('24.95','2,495')}),/nonnegative price/);
});
