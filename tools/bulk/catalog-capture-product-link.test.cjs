'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs');
const {catalogCaptureRuntime}=require('../../ops/csv-header-runtime.cjs');
require('./exp-commerce.js');
const full=KitPack.find(x=>x.id==='catalog-capture-product-link-review');
const scope={};
// Inject only the generated script's global assignment; keep Node's value
// prototypes so strict comparisons exercise the same assertions for both packs.
new Function('globalThis',catalogCaptureRuntime(fs.readFileSync(require.resolve('./exp-commerce.js'),'utf8')))(scope);
const [isolated]=scope.KitPack;
const t=process.env.KIT_CATALOG_TEST_ISOLATED==='1'?isolated:full;
test('single-tool runtime preserves worked examples, output and follow-up',()=>{
 assert.equal(scope.KitPack.length,1);
 assert.equal(JSON.stringify(isolated),JSON.stringify(full));
 for(const input of [{src:full.fields[0][2],reference:full.referenceExample},full.medusaExample,
   ...[full.regionalExample,full.wideExample,full.tabExample].map(src=>({src}))]){
  for(const method of ['run','reviewCsv','isFictionalRun','findingPositionLists']){
   const encode=value=>JSON.stringify(value,(_key,item)=>Object.prototype.toString.call(item)==='[object Map]'?[...item]:item);
   assert.equal(encode(isolated[method](input)),encode(full[method](input)),method);
  }
 }
});
const codeRows=src=>t.reviewCsv({src}).trim().split('\r\n').slice(1);
test('states the evidence scope, including when two inputs yielded no complete pairs',()=>{
 const header='product_name,price,product_url\n';
 const capture=header+'PRIVATE,10,https://private.test/p';
 const missing=header+'PRIVATE,10,https://private.test/q';
 const incomplete=header+'PRIVATE,,https://private.test/p';
 assert.match(t.run({src:capture}),/capture only\. No reference comparison or live-page check was run\.[\s\S]+Findings: 0/);
 for(const reference of [missing,incomplete,capture+'\nPRIVATE,10,https://private.test/p']){
  const report=t.run({src:capture,reference});
  assert.match(report,/two saved snapshots[\s\S]+No complete one-to-one pair/);
  assert.doesNotMatch(report,/PRIVATE|private\.test/);
  assert.doesNotMatch(t.reviewCsv({src:capture,reference}),/sign-off|Scope:/);
 }
 assert.doesNotMatch(t.run({src:capture,reference:capture}),/No complete one-to-one pair/);
});
test('identical compared rows prompt a provenance check without adding a file finding',()=>{
 const src='product_name,price,product_url\nPrivate,10,https://private.test/p\nSecond,20,https://private.test/q\nPrivate,10,https://private.test/p';
 const reference='Product Link\tSKU\tPrice\tProduct Name\r\nhttps://private.test/q\tx\t20\tSecond\r\nhttps://private.test/p\ty\t10\tPrivate\r\nhttps://private.test/p\tz\t10\tPrivate';
 const report=t.run({src,reference});
 assert.match(report,/Same compared rows on both sides, including repeats/);
 assert.doesNotMatch(report,/Private|private\.test/);
 assert.doesNotMatch(t.reviewCsv({src,reference}),/independent|same_compared/i);
 assert.doesNotMatch(t.run({src,reference:reference.replace('https://private.test/q\tx\t20\tSecond','https://private.test/p\tx\t10\tPrivate')}),/Same compared rows/);
 assert.doesNotMatch(t.run({src,reference:reference.replace('\t20\t','\t20.00\t')}),/Same compared rows/);
 assert.doesNotMatch(t.run({src}),/Same compared rows/);
});
test('catalog file decoding is exact for UTF-8 and marked UTF-16, and rejects malformed files',()=>{
 const txt='product_name\tprice\tproduct_url\r\n"Échelle 🐈\r\n限定"\t12,50 EUR\thttps://example.invalid/p';
 const le=Buffer.from('\ufeff'+txt,'utf16le'),be=Buffer.from(le).swap16();
 for(const blob of [Buffer.from(txt),Buffer.from('\ufeff'+txt),le,be]){
  const decoded=t.decodeCsvFile(blob);
  assert.equal(decoded,txt);
  assert.deepEqual(codeRows(decoded),[]);
 }
 for(const broken of [Buffer.from(txt,'utf16le'),Buffer.from([0xff,0xfe,0x61]),Buffer.from([0xfe,0xff,0xd8,0]),Buffer.from([0xff,0xfe,0,0,0x61,0,0,0])])
  assert.throws(()=>t.decodeCsvFile(broken),/byte-order mark/);
});
test('sample separates variant URL parameters and flags exact links with conflicting captured prices',()=>{
 const src=t.fields[0][2];
 assert.equal(t.run({src}),t.expected);
 assert.deepEqual(codeRows(src),['3,3,same_url_different_fields','4,3,same_url_different_fields','5,,blank_price','5,,invalid_url']);
});
test('re-exported fixtures stay fictional; compared cells and repeat counts stay exact',()=>{
 const rows=t.fields[0][2].split('\n').slice(1).map(row=>row.split(',')).reverse();
 const reformatted='\ufeffProduct Link\tOther\tPrice\tProduct Name\r\n'+rows.map(([name,price,url])=>
  [url,'metadata',price,name].map(cell=>'"'+cell+'"').join('\t')).join('\r\n');
 assert.equal(t.isFictionalField('src',reformatted),true);
 assert.equal(t.isFictionalRun({src:reformatted}),true);
 assert.match(t.findingPositionLists({src:reformatted}).followup,/^FICTIONAL EXAMPLE/);
 assert.equal(t.isFictionalField('src',reformatted.replace('"Notebook"','"Notebook rev 2"')),false);
 assert.equal(t.isFictionalField('src',reformatted.replace('USD 14.00','USD 14')),false);
 assert.equal(t.isFictionalField('src',reformatted+'\r\n'+reformatted.split('\r\n').at(-1)),false);
 assert.equal(t.isFictionalField('src',reformatted.replace('Product Link','Incompatible column')),false);
 assert.equal(t.isFictionalField('src',t.referenceExample),false);
});
test('suggests only follow-ups supported by the results, never raw capture values',()=>{
 const head='product_name,price,product_url\n';
 const actions=(src,reference)=>t.findingPositionLists({src,reference}).actions;
 assert.deepEqual(actions(t.fields[0][2],t.referenceExample),['variant','values','coverage']);
 assert.deepEqual(actions(head+'Private,,https://private.test/p'),['values']);
 assert.deepEqual(actions(head+'Private,10,https://private.test/p'),[]);
 assert.deepEqual(actions(head+'Private,10,https://private.test/p\nPrivate,10,https://private.test/p'),['variant']);
 assert.deepEqual(actions(head+'Private,10,https://private.test/p',head+'Private,10,https://private.test/other'),['coverage']);
});
test('the follow-up draft groups all findings with exact source positions, not data',()=>{
 const head='product_name,price,product_url\n', key='https://private.invalid/SECRET-URL';
 const src=head+'"SECRET-NAME\ncontinued",SECRET-PRICE,'+key;
 const ref=head+'Other,OTHER-PRICE,'+key;
 const draft=t.findingPositionLists({src,reference:ref}).followup;
 assert.match(draft,/\[price_differs\] [^\n]+\n- Capture line 2 \/ Reference line 2/);
 assert.match(draft,/\[name_differs\] [^\n]+\n- Capture line 2 \/ Reference line 2/);
 assert.doesNotMatch(draft,/SECRET|continued|Other|private\.invalid/);
 assert.match(t.findingPositionLists({src,reference:src}).followup,/^$/);
 assert.match(t.findingPositionLists({src:t.fields[0][2],reference:t.referenceExample}).followup,/^FICTIONAL EXAMPLE/);
 const many=head+Array.from({length:82},(_,i)=>'Name,,https://private.invalid/'+i).join('\n');
 assert.match(t.findingPositionLists({src:many}).followup,/- Capture line 83$/);
});
test('recognizes delivery headers, preserves physical line starts, ignores blank separators but not empty three-column rows',()=>{
 const src='\ufeffProduct Name,Price,Product Link\r\n"Private\r\nName","1,00 EUR",https://store.example/a?key=PRIVATE\r\n\r\n'
  +'"Private\r\nName","1,00 EUR",https://store.example/a?key=PRIVATE\r\n,,';
 assert.deepEqual(codeRows(src),['2,2,same_url_same_fields','5,2,same_url_same_fields',
  '7,,blank_name','7,,blank_price','7,,blank_url']);
 assert.doesNotMatch(t.run({src}),/Private|PRIVATE|1,00|store\.example/);
});
test('rejects non-web schemes, credentials, padding, backslashes and malformed escapes without echoing them',()=>{
 const links=['/item','//store.example/item','javascript:foo','https://@example.test/p','https://me:secret@example.test/p',
  ' https://example.test/p','https://example.test has space/p','https://example.test\\p','https://example.test/%xz'];
 const src=['product_name,price,product_url',...links.map(link=>'Item,10,'+link)].join('\n');
 assert.deepEqual(codeRows(src),links.map((_,i)=>(i+2)+',,invalid_url'));
 assert.throws(()=>t.validateCsvFile('src','a,b,c\nx,y,z'),/use three columns/i);
 assert.throws(()=>t.validateCsvFile('src','product_name,price,product_url\nItem,10'),/line 2/);
});
test('follow-up lists every physical start line in each shared URL group without inventing pairs',()=>{
 const h='product_name,price,product_url';
 const src=[h,'"PRIVATE\nblue",,https://example.test/shared','Other,4,https://example.test/other','PRIVATE red,9,https://example.test/shared'].join('\r\n');
 const reference=[h,'Other,4,https://example.test/other','PRIVATE green,8,https://example.test/shared'].join('\n');
 const preview=t.run({src,reference});
 assert.match(preview,/Capture lines 2, 5; reference line 3: repeated URL on either side; no one-to-one comparison/);
 assert.doesNotMatch(preview,/PRIVATE|example\.test|Capture line 2 \/ reference line 3/);
 const draft=t.findingPositionLists({src,reference}).followup;
 assert.match(draft,/\[reference_pair_ambiguous\][^\n]*\n- Capture lines 2, 5; reference line 3 \(not paired\)/);
 assert.doesNotMatch(draft,/PRIVATE|example\.test|Capture line 2 \/ Reference line 3/);
 assert.match(t.reviewCsv({src,reference}),/^2,3,,,reference_pair_ambiguous\r?$/m);
 const second=t.findingPositionLists({src:reference,reference:src}).followup;
 assert.match(second,/- Capture line 3; reference lines 2, 5 \(not paired\)/);
});
test('the ambiguous group preview is bounded but the position-only exports retain late source rows',()=>{
 const h='product_name,price,product_url', row='Private,1,https://example.test/shared';
 const src=[h,...Array(20).fill(row)].join('\n'),reference=h+'\n'+row;
 const preview=t.run({src,reference});
 assert.match(preview,/Capture lines 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13 \(\+8 more; see downloads\); reference line 2:/);
 assert.doesNotMatch(preview,/price differs|example\.test|Private/);
 assert.match(t.reviewCsv({src,reference}),/^21,,2,,same_url_same_fields\r?$/m);
 assert.match(t.findingPositionLists({src,reference}).followup,/19, 20, 21; reference line 2 \(not paired\)/);
});
test('optional supplied reference compares unique literal links, with stable positions and no source values',()=>{
 const hdr='product_name,price,product_url';
 const src=[hdr,'PrivateX,USD 1.00,https://capture.test/a?var=1','B,EUR 5,https://capture.test/b',
  'C,1,https://capture.test/c','C,2,https://capture.test/c','D,9,https://capture.test/d','E,,https://capture.test/e',
  'Equal,USD 10.00,https://capture.test/same'].join('\n');
 const reference=[hdr,'PrivateY,USD 1,https://capture.test/a?var=1','B,EUR 5,https://capture.test/b?var=2',
  'C,1,https://capture.test/c','D,9,https://capture.test/d','D,9,https://capture.test/d','E,7,https://capture.test/e',
  'Equal,USD 10.00,https://capture.test/same'].join('\n');
 const report=t.run({src,reference});
 assert.match(report,/One-to-one pairs with both fields present: 2 · Exact name and price matches: 1/);
 assert.match(report,/Repeated links not paired: 2 · Unique pairs with missing fields: 1/);
 assert.doesNotMatch(report,/PrivateX|PrivateY|USD|capture\.test/);
 assert.deepEqual(t.reviewCsv({src,reference}).trim().split('\r\n'),[
  'capture_line,reference_line,capture_group_first_line,reference_group_first_line,issue',
  '2,2,,,name_differs','2,2,,,price_differs','3,,,,not_in_reference','4,4,,,reference_pair_ambiguous',
  '6,5,,,reference_pair_ambiguous',',3,,,not_in_capture','4,,4,,same_url_different_fields',
  '5,,4,,same_url_different_fields','7,,,,blank_price',',5,,5,same_url_same_fields',',6,,5,same_url_same_fields']);
 assert.throws(()=>t.run({src,reference:'bad,kind,location\nX,Y,Z'}),/^Error: Reference CSV: use three columns/);
});
test('paired or mixed fictional captures are excluded; replacing both fixture fields counts as real input',()=>{
 const src=t.fields[0][2];
 const reference=t.referenceExample.replace(/\n/g,'\r\n')+'\r\n';
 const customSrc=src.replace(/^(.*\n)[^,]+,/, '$1Custom product,');
 const customReference=reference.replace('USD 11.00','USD 11.01');
 assert.notEqual(customSrc,src);
 assert.notEqual(customReference,reference);
 assert.equal(t.isFictionalRun({src,reference}),true);
 assert.equal(t.isFictionalRun({src,reference:customReference}),true);
 assert.equal(t.isFictionalRun({src:customSrc,reference}),true);
 assert.equal(t.isFictionalRun({src:customSrc,reference:customReference}),false);
});
test('identical names and prices across different link spellings do not imply duplicate identity',()=>{
 const src='product_name,price,product_url\nItem,1,https://example.com/a?x=1&v=2\nItem,1,https://example.com/a?v=2&x=1';
 assert.deepEqual(codeRows(src),[]);
 assert.match(t.run({src}),/Distinct usable link strings: 2/);
});
test('repeated one-sided links count once as missing; shared repeats remain ambiguous',()=>{
 const h='product_name,price,product_url\n';
 const x=k=>'Item,1,https://example.test/'+k;
 const src=h+[x('capture'),x('capture'),x('shared'),x('shared'),x('match')].join('\n');
 const reference=h+[x('reference'),x('reference'),x('shared'),x('match')].join('\n');
 const output=t.run({src,reference});
 assert.match(output,/Distinct usable links only in capture: 1 · Only in reference: 1/);
 assert.match(output,/Repeated links not paired: 1/);
 assert.deepEqual(t.reviewCsv({src,reference}).trim().split('\r\n').slice(1,4),[
  '2,,,,not_in_reference','4,4,,,reference_pair_ambiguous',',2,,,not_in_capture']);
 assert.match(t.reviewCsv({src,reference}),/^3,,2,,same_url_same_fields\r?$/m);
 assert.doesNotMatch(output,/example\.test/);
});
test('each header independently selects comma or semicolon without changing price text or quoted URL',()=>{
 const src='\uFEFF\r\n"Product Name";"Price";"Product Link"\r\n"Mug;\nblue";12,50 EUR;"https://store.example/m;a"\r\n;;';
 const reference='product_name,price,product_url\n"Mug;\nblue","12,50 EUR",https://store.example/m;a';
 assert.match(t.run({src,reference}),/pairs with both fields present: 1 · Exact name and price matches: 1/);
 assert.deepEqual(t.reviewCsv({src,reference:reference.replace('12,50','12.50')}).trim().split('\r\n').slice(1),
  ['3,2,,,price_differs','5,,,,blank_name','5,,,,blank_price','5,,,,blank_url']);
 assert.throws(()=>t.validateCsvFile('src','product_name;price;product_url\nMug,12,https://store.example/'),/line 2: column count differs.*expected 3/);
 assert.throws(()=>t.validateCsvFile('src','product_name;price;product_url\n"Mug;12;https://store.example/'),/malformed quoted CSV field/);
 assert.equal(t.isFictionalRun({src:t.regionalExample+'\r\n',reference:''}),true);
});
test('500-row handoff is order-independent and reports moved or missing links by position',()=>{
 const h='product_name,price,product_url';
 const rows=Array.from({length:500},(_,i)=>'Item '+i+',USD 10.01,https://catalog.example/products/item?variant='+i);
 const reference=[h,...rows].join('\n');
 const captureRows=rows.slice().reverse();
 captureRows[0]=captureRows[0].replace('USD 10.01','USD 10.02');
 captureRows[1]=captureRows[1].replace('variant=498','variant=498-new');
 const src=[h,...captureRows].join('\n');
 assert.match(t.run({src,reference}),/One-to-one pairs with both fields present: 499 · Exact name and price matches: 498/);
 assert.deepEqual(t.reviewCsv({src,reference}).trim().split('\r\n').slice(1),
  ['2,501,,,price_differs','3,,,,not_in_reference',',500,,,not_in_capture']);
});
test('each three-column file maps its own header order without changing cells or source positions',()=>{
 const src='Product Link;Price;Product Name\r\nhttps://store.example/a;12,50 EUR;"Blue\r\nmug"';
 const reference='price,product_url,product_name\n12.50 EUR,https://store.example/a,"Blue\r\nmug"';
 assert.match(t.run({src,reference}),/reference line 2: displayed price differs/);
 assert.equal(t.reviewCsv({src,reference}).split('\r\n')[1],'2,2,,,price_differs');
 assert.deepEqual(t.findingPositions({src,reference}),[{key:'src',start:2,end:3},{key:'reference',start:2,end:3}]);
});
test('pasted spreadsheet tabs can be compared against CSV while keeping comma prices and multiline names',()=>{
 const src='\ufeff'+t.tabExample.replace(/\n/g,'\r\n')+'\r\n';
 const reference='product_name,price,product_url\n"Mug,\nblue","12.50 EUR",https://store.example/mug?variant=blue';
 assert.match(t.run({src,reference}),/One-to-one pairs with both fields present: 1 · Exact name and price matches: 0/);
 assert.deepEqual(t.findingPositions({src,reference}),[{key:'src',start:2,end:3},{key:'reference',start:2,end:3}]);
 assert.equal(t.reviewCsv({src,reference}).split('\r\n')[1],'2,2,,,price_differs');
 assert.equal(t.isFictionalRun({src,reference}),true);
 assert.throws(()=>t.validateCsvFile('src','product_name\tprice\tproduct_url\nItem,12,https://test.invalid/p'),/line 2: column count differs.*expected 3/);
});
test('wide exports preserve physical rows and ignore only the extra columns',()=>{
 const src='product_url,Notes,price,SKU,product_name,"Image; library"\nhttps://store.example/a,"INTERNAL\nSECRET",12,A1,Blue,cdn/a';
 const reference='SKU;Product Link;Price;Product Name\nX;https://store.example/a;11;Blue';
 assert.equal(t.reviewCsv({src,reference}),'capture_line,reference_line,capture_group_first_line,reference_group_first_line,issue\r\n2,2,,,price_differs\r\n');
 assert.doesNotMatch(t.run({src,reference}),/SECRET|INTERNAL|store.example|cdn\/a/);
 assert.deepEqual(t.findingPositions({src,reference}),[{key:'src',start:2,end:3},{key:'reference',start:2,end:2}]);
 assert.equal(t.isFictionalRun({src:t.wideExample+'\r\n'}),true);
 assert.match(t.run({src:t.wideExample}),/Findings: 0/);
});
test('delimiter detection honors the full logical header with a multiline extra column',()=>{
 const link='https://private.invalid/item';
 const reference='product_name,price,product_url\nItem,11,'+link;
 for(const separator of [',',';','\t']){
  const src='\ufeff\r\n'+['"PRIVATE\r\nnotes;\t,""draft"""','Product Link','Price','Product Name'].join(separator)+'\r\n'+
    ['ignore',link,'12','Item'].join(separator);
  assert.equal(t.reviewCsv({src,reference}).split('\r\n')[1],'4,2,,,price_differs');
  assert.doesNotMatch(t.run({src,reference}),/PRIVATE|draft|private.invalid/);
  assert.throws(()=>t.validateCsvFile('src',src+'\r\n"unfinished'),/line 5: malformed quoted CSV field/);
 }
});
test('duplicate required aliases and shifted data fail without guessing',()=>{
 for(const header of ['product_name,price,Price,product_url','product_name,price,product_url,Product Link','Product Name;product_name;Price;Product Link'])
  assert.throws(()=>t.validateCsvFile('src',header+'\n1,2,3,4'),/duplicate required header or alias/i);
 assert.throws(()=>t.validateCsvFile('src','price,product_url,product_name,notes\n1,2,3'),/line 2: column count differs.*expected 4/i);
 assert.throws(()=>t.validateCsvFile('reference','product_name,price,URL,SKU\nX,12,Y,1'),/use three columns/i);
 assert.throws(()=>t.validateCsvFile('reference','product_name;"Price";SKU\n"Private product";"12,50";1'),
  /^Error: Reference CSV: .*Missing: product_url\./);
 assert.throws(()=>t.validateCsvFile('src','\nSKU\tProduct Link\tproduct_name\tproduct_url\n123\thttps://test.invalid/a\tPrivate\thttps://test.invalid/b'),
  /^Error: Product CSV: duplicate required header or alias on line 2: product_url in columns 2, 4\..*Missing: price\./);
});
test('finding positions use both sources, deduplicate reported lines and include the full quoted record',()=>{
 const header='product_name,price,product_url';
 const src='\ufeff'+header+'\r\n"private\r\nred",1,https://example.test/a\r\n\r\nA,,/relative';
 const reference=header+'\n"private\nblue",2,https://example.test/a\nB,2,https://example.test/b';
 assert.deepEqual(t.findingPositions({src,reference}),[
  {key:'src',start:2,end:3},{key:'reference',start:2,end:3},
  {key:'reference',start:4,end:4},{key:'src',start:5,end:5}]);
 assert.deepEqual(t.findingPositions({src:header+'\nA,1,https://example.test/a'}),[]);
 const many=header+'\n'+Array.from({length:100},()=>',,').join('\n');
 assert.ok(t.findingPositions({src:many}).length<100);
 assert.equal(codeRows(many).length,300);
});
test('full report locates a late multiline record on the correct side independently of the preview',()=>{
 const header='product_name,price,product_url';
 const rows=Array.from({length:81},(_,i)=>'Item,12,https://example.test/'+i);
 const src=[header,...rows].join('\n');
 const reference=header+'\n"Late\nprivate",10,https://example.test/other';
 const {preview,all,hasOverflow}=t.findingPositionLists({src,reference});
 assert.equal(hasOverflow,true);
 assert.equal(preview.length,80);
 assert.deepEqual(all.get('src:82'),{key:'src',start:82,end:82});
 assert.deepEqual(all.get('reference:2'),{key:'reference',start:2,end:3});
 assert.equal(all.has('reference:3'),false);
 assert.equal(t.findingPositionLists({src:header+'\n'+rows[0]}).hasOverflow,false);
});
