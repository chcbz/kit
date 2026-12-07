'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const pack=vm.runInNewContext(fs.readFileSync(require.resolve('./exp-commerce.js'),'utf8')+'\nKitPack');
const tool=pack.find(t=>t.id==='shopify-catalog-fixed-price-readback');
const mapper=pack.find(t=>t.id==='shopify-catalog-csv-to-fixed-price-tsv');
const [{2:samplePlan},{2:sampleObserved}]=tool.fields;
const header=samplePlan.split('\n')[0], tsv=(...rows)=>[header,...rows].join('\n');
const csvHeader='approved_line,readback_line,issue\r\n';

test('fixed price example remains unchanged and exports only positions and codes',()=>{
 const input={plan:samplePlan,observed:sampleObserved};
 assert.equal(tool.run(input),tool.expected);
 assert.equal(tool.reviewCsv(input),csvHeader+
   '2,2,compare_price_mismatch\r\n3,3,fixed_price_mismatch\r\n4,4,currency_mismatch\r\n');
 assert.ok(tool.isFictionalRun({plan:'\uFEFF'+samplePlan.replaceAll('\n','\r\n')+'\r\n',observed:header}));
 assert.ok(tool.isFictionalRun({plan:header,observed:sampleObserved}));
});

test('fixed-price result retains physical lines, blank vs zero and exact amount matches',()=>{
 const plan=tsv('Private\t商品\t0001\tCAD\t0\t2','','Private\t商品\t0002\tCAD\t5\t',
   'Private\t商品\t0003\tCAD\t8\t','Private\t商品\t0004\tCAD\t3.10\t');
 const observed=tsv('','Private\t商品\t0004\tCAD\t3.100000\t','Private\t商品\t0001\tCAD\t\t4',
   'Private\t商品\t0002\tUSD\t99\t10','Private\t商品\t0005\tCAD\t7\t');
 assert.match(tool.run({plan,observed}),/Exact price matches: 1\nFindings: 4/);
 assert.equal(tool.reviewCsv({plan,observed}),csvHeader+
   '2,4,fixed_price_mismatch\r\n2,4,compare_price_mismatch\r\n2,4,compare_at_without_fixed_price\r\n'+
   '4,5,currency_mismatch\r\n5,,missing_readback\r\n,6,outside_approval_scope\r\n');
 assert.equal(tool.reviewCsv({plan:tsv('a\tb\tc\tUSD\t0\t'),observed:header}),csvHeader+'2,,missing_readback\r\n');
 assert.equal(tool.reviewCsv({plan,observed:plan}),csvHeader);
});

test('TSV picker rejects malformed or ambiguous price files',()=>{
 const row='a\tb\tc\tUSD\t10\t12';
 assert.throws(()=>tool.validateTsvFile('plan',header),/approved price row/);
 assert.throws(()=>tool.validateTsvFile('observed',tsv(row,'',row)),/Readback line 4: use a unique/);
 assert.throws(()=>tool.validateTsvFile('observed',tsv(row.replace('10','1,0'))),/nonnegative price/);
 assert.throws(()=>tool.validateTsvFile('plan',tsv(row.replace('10',''))),/requires a fixed price/);
 assert.throws(()=>tool.validateTsvFile('observed','Catalog Title,SKU,Handle,Fixed Price,Compare At,Published'),/sample TSV header/);
});

test('catalog converter preserves keys, blank and zero and interoperates with price checker',()=>{
 const csv=mapper.fields[0][2],currency='USD';
 const mapped=mapper.fileExport({csv:'\uFEFF'+csv.replaceAll('\n','\r\n'),currency});
 assert.equal(mapped,tsv('Spring, CA\ttee\t0001\tUSD\t24.950\t29.00',
   'Spring, CA\ttee\t0002\tUSD\t0\t','Spring, CA\ttee\t0003\tUSD\t\t')+'\n');
 assert.equal(tool.reviewCsv({plan:mapped,observed:mapped}),csvHeader);
 assert.ok(tool.isFictionalRun({plan:mapped,observed:sampleObserved.replace('tee','private')}));
 assert.ok(mapper.isFictionalRun({csv,currency}));
 assert.throws(()=>mapper.fileExport({csv,currency:''}),/three-letter currency/);
});

test('catalog converter rejects mixed catalogs, duplicates and non-native headers',()=>{
 const source='SKU,Published,Compare At,Handle,Fixed Price,Catalog Title\n';
 const csv=source+'0001,TRUE,,tee,0,CA';
 assert.match(mapper.fileExport({csv,currency:'CAD'}),/CA\ttee\t0001\tCAD\t0\t/);
 for(const [body,message] of [
   [csv+'\n0002,TRUE,,tee,3,US',/line 3: multiple catalog titles/],
   [csv+'\n0001,TRUE,,tee,3,CA',/line 3: repeated handle and SKU/],
   [csv+'\n,TRUE,,tee,3,CA',/line 3: use a catalog title, explicit handle and explicit SKU/],
   [csv+'\n0002,TRUE',/line 3: row width/],
   [csv.replace('Catalog Title','SKU'),/unique Catalog Title/],
   ['Handle,Variant SKU,Variant Price\ntee,0002,8',/Markets catalog export/],
 ])assert.throws(()=>mapper.validateCsvFile('csv',body),message);
});
