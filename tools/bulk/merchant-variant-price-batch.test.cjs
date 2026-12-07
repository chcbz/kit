const fs=require('node:fs'),path=require('node:path'),test=require('node:test'),assert=require('node:assert/strict');
require('./free-merchant-price-batch.js');
const tool=KitPack.find(x=>x.id==='merchant-variant-price-batch-review');
const join=KitPack.find(x=>x.id==='merchant-supplemental-id-match-review');
const change=KitPack.find(x=>x.id==='merchant-supplemental-value-change-review');
const coverage=KitPack.find(x=>x.id==='merchant-supplemental-variant-coverage');
const mapper=KitPack.find(x=>x.id==='merchant-supplemental-csv-column-mapper');
const scope=KitPack.find(x=>x.id==='merchant-supplemental-feed-scope-review');
test('two different scopes can share a product ID, but partial matches are not safe',()=>{
 const example=Object.fromEntries(scope.fields.map(([key,,value])=>[key,value]));
 assert.equal(scope.run(example),scope.expected);
 assert.equal(scope.reviewCsv(example),'source,data_record,issue\r\nsupplemental,2,id_only_different_scope\r\nsupplemental,3,invalid_feed_label\r\nsupplemental,4,missing_primary_id\r\n');
});
test('scope findings fail closed on duplicate and unclear tuples without mirroring IDs, labels or language',()=>{
 const h='id,feed_label,content_language\n';
 const data={primary:h+'=SECRET,LABEL,en\n=SECRET,LABEL,en\nA,CA,fr\nA,,fr\nB,US,en\nC,US,en\n001,US,en',
   supplemental:h+'=SECRET,LABEL,en\nA,CA,fr\nB,US,en\nB,US,en\nC,"US\n",en\n1,US,en\nC,US,"en\n"'};
 const report=scope.reviewCsv(data);
 assert.match(report,/primary,1,duplicate_scope/);
 assert.match(report,/supplemental,1,ambiguous_primary_scope\r\nsupplemental,2,unresolved_primary_scope\r\nsupplemental,3,duplicate_scope\r\nsupplemental,4,duplicate_scope\r\nsupplemental,5,invalid_feed_label\r\nsupplemental,6,missing_primary_id\r\nsupplemental,7,invalid_language_shape/);
 assert.doesNotMatch(report,/SECRET|LABEL|,en/);
 assert.throws(()=>scope.validateCsvFile('primary','id,feed_label\n1,US'),/Expected exact header/);
});
const mapInput=Object.fromEntries(mapper.fields.map(([key,,value])=>[key,value]));
test('fictional exports round-trip through the mapper and identify the omitted sibling',()=>{
 const read=name=>fs.readFileSync(path.join(__dirname,'../../public/collections/commerce/merchant-supplemental-'+name+'-example.csv'),'utf8');
 assert.equal(read('export').trimEnd(),mapInput.csv);
 const primary=mapper.fileExport({...mapInput,csv:read('export')});
 const supplemental=mapper.fileExport({csv:read('update'),idColumn:'Seller SKU',target:'id'});
 assert.equal(primary,'id,item_group_id\r\n001,Jacket\r\n002,Jacket\r\n003,Cap\r\n');
 assert.equal(supplemental,'id\r\n001\r\n');
 assert.match(coverage.reviewCsv({primary,supplemental}),/primary_group,1,partial_group,1,1,0/);
 assert.equal(mapper.run(mapInput),mapper.expected);
});
test('selected columns preserve literal text and reject ambiguous headers, malformed rows and silent blanks',()=>{
 const map=(csv,overrides={})=>mapper.fileExport({...mapInput,csv,...overrides});
 assert.equal(map('Code,Color,unused\r\n001,"  Blue,""deep""  ",KEEP_OUT\r\n007,"line\r\nbreak",KEEP_OUT',{idColumn:'Code',carryColumn:'Color',target:'value'}),
   'id,value\r\n001,"  Blue,""deep""  "\r\n007,"line\nbreak"\r\n');
 assert.throws(()=>map('Code,Code\nA,B',{idColumn:'Code',target:'id'}),/more than once/);
 assert.throws(()=>map('Code,Color\n,Red',{idColumn:'Code',target:'id'}),/blank/);
 assert.throws(()=>map('Code,Color\n01,Blue',{idColumn:'code',target:'id'}),/not found/);
 assert.throws(()=>map('Code,Color\n01,Blue',{idColumn:'Code',carryColumn:'Code',target:'value'}),/different source/);
 assert.throws(()=>mapper.validateCsvFile('csv','Code,Color\n01'),/Wrong column count/);
 assert.throws(()=>mapper.fileExport({csv:'Code,Value\n01,'+'a'.repeat(159986),idColumn:'Code',carryColumn:'Value',target:'item_group_id'}),/prepared CSV exceeds/);
});
test('group coverage excludes untouched groups and distinguishes partial from complete',()=>{
 const input=Object.fromEntries(coverage.fields.map(([key,,value])=>[key,value]));
 assert.equal(coverage.run(input),coverage.expected);
 assert.equal(coverage.reviewCsv(input),'source,data_record,status,covered,not_in_update,unresolved\r\nprimary_group,1,partial_group,1,1,0\r\nprimary_group,3,all_observed,2,0,0\r\nsupplemental,4,missing_primary_id,,,\r\n');
});
test('ambiguous IDs remain unresolved and never count toward full group coverage',()=>{
 const input={primary:'id,item_group_id\n001,G\n002,G\n003,G\n003,H\n,H\nABC,H\n0031,g\n04,\n=SECRET,H',
              supplemental:'id\n001\n001\n003\n1\nabc\n04\n=SECRET'};
 const report=coverage.reviewCsv(input);
 assert.match(report,/primary_group,1,unresolved_group,0,1,2/);
 assert.match(report,/primary_group,4,unresolved_group,1,1,2/);
 assert.match(report,/supplemental,6,no_valid_group_in_primary/);
 assert.doesNotMatch(report,/SECRET|ABC|all_observed|primary_group,7/);
 assert.throws(()=>coverage.validateCsvFile('primary','id,value\n001,test'),/Expected exact header/);
});
test('value change example distinguishes literal changes, unchanged text, blanks and unrelated IDs',()=>{
 const example=Object.fromEntries(change.fields.map(([key,,value])=>[key,value]));
 assert.equal(change.run(example),change.expected);
 assert.equal(change.reviewCsv(example),'supplemental_data_record,status\r\n1,different_text\r\n2,unchanged_text\r\n3,unresolved_blank_update\r\n4,missing_primary_id\r\n');
});
test('value review handles exact IDs, quoted text, duplicates and blank baselines without exposing inputs',()=>{
 const data={primary:'id,value\n001,B\nABC,C\nDUP,X\nDUP,Y\nZERO,"  "\n=SECRET,"Red,Dark"\nSP,C\nCASE,Green\nREP,Black',
   supplemental:'id,value\n1,B\nabc,C\nDUP,X\nZERO,Blue\n=SECRET,"Red,Dark"\nSP," C"\nCASE,green\nREP,Blue\nREP,White\n ," " '};
 assert.throws(()=>change.run(data),/Unexpected text after a quoted/);
 data.supplemental=data.supplemental.slice(0,-1);
 const actual=change.reviewCsv(data).trimEnd().split('\r\n').slice(1).map(r=>r.split(',')[1]);
 assert.deepEqual(actual,['missing_primary_id','missing_primary_id','ambiguous_primary_id','unresolved_blank_baseline','unchanged_text','different_text','different_text','duplicate_supplemental_id','duplicate_supplemental_id','invalid_id']);
 for(const result of [change.run(data),change.reviewCsv(data)])assert.doesNotMatch(result,/SECRET|Red|Dark|Black|White|001/);
 assert.throws(()=>change.validateCsvFile('primary','id,value\nA,B,C'),/Primary source: Expected 2 column/);
});
const sample=fs.readFileSync(path.join(__dirname,'../../public/collections/commerce/merchant-price-batch-example.csv'),'utf8');
const input=(...rows)=>({csv:[tool.inputCsvHeader,...rows].join('\n')});
test('fictional batch matches the built-in example and flags only affected records',()=>{
 assert.equal(sample.trimEnd(),tool.fields[0][2]);
 assert.equal(tool.run({csv:sample}),tool.expected);
 assert.equal(tool.reviewCsv({csv:sample}),'data_record,field,issue\r\n1,checkout_price,above_feed\r\n2,checkout_price,not_checked\r\n');
});
test('preserves literal IDs; duplicate and malformed rows never become matches',()=>{
 const data=input('001,25 USD,25 USD,25 USD','1,25 USD,25 USD,25 USD','A,25 USD,25 USD,25 USD','a,25 USD,25 USD,25 USD','001,25 USD,25 USD,25 USD','','" padded ",25 USD,25 USD,25 USD');
 assert.match(tool.run(data),/^6 data records\. Matched at both readbacks: 3\. Needs review: 3\./);
 assert.equal(tool.reviewCsv(data),'data_record,field,issue\r\n1,variant_id,duplicate_variant_id\r\n5,variant_id,duplicate_variant_id\r\n6,variant_id,invalid_variant_id\r\n');
});
test('redacted reports keep independent findings without exposing formula-like IDs or prices',()=>{
 const data=input('"=PRIVATE,NAME",0.30 USD,0.29 USD,0.30 CAD','B,,9 USD,9 USD','C,20 USD,,20.345 USD');
 const report=tool.reviewCsv(data);
 assert.equal(report,'data_record,field,issue\r\n1,landing_price,below_feed\r\n1,checkout_price,currency_mismatch\r\n2,feed_price,missing_feed_price\r\n3,landing_price,not_checked\r\n3,checkout_price,invalid_price\r\n');
 assert.doesNotMatch(tool.run(data),/PRIVATE|0\.29|CAD/);
 assert.throws(()=>tool.run({csv:'id,missing\nA,1'}),/Expected exact header/);
});
test('long text findings are capped while the export retains every flagged record',()=>{
 const data=input(...Array.from({length:81},(_,i)=>i+',1 USD,1 USD,'));
 assert.match(tool.run(data),/Only the first 80 findings/);
 assert.equal(tool.reviewCsv(data).trimEnd().split('\r\n').length,82);
});
test('local picker rejects a malformed sheet without rejecting valid review findings',()=>{
 assert.doesNotThrow(()=>tool.validateLocalCsv(sample));
 assert.throws(()=>tool.validateLocalCsv('id,value\nA,1'),/Expected exact header/);
 assert.throws(()=>tool.validateLocalCsv(tool.inputCsvHeader+'\nA,1'),/4 column/);
 assert.throws(()=>tool.validateLocalCsv('x'.repeat(160001)),/160,000/);
});
test('supplemental matching preserves case and zeros and never upgrades a hint to a match',()=>{
 const input={primary:'\uFEFFid\r\n001\r\nABC\r\nDUP\r\nDUP\r\n"padded "\r\n=PRIVATE',supplemental:'id\n1\nabc\nDUP\n001\n=X\n001\n=PRIVATE'};
 assert.match(join.run(input),/^Supplemental records: 7\. Exact unique matches: 1\. Supplemental records to review: 6\./);
 assert.equal(join.reviewCsv(input),'source,data_record,issue\r\nprimary,3,duplicate_id\r\nprimary,4,duplicate_id\r\nprimary,5,invalid_id\r\nsupplemental,1,zero_padding_candidate\r\nsupplemental,2,case_only_candidate\r\nsupplemental,3,ambiguous_primary\r\nsupplemental,4,duplicate_id\r\nsupplemental,5,missing_primary\r\nsupplemental,6,duplicate_id\r\n');
 assert.doesNotMatch(join.run(input),/PRIVATE|001/);
 assert.throws(()=>join.run({primary:'id\nA',supplemental:'SKU\nA'}),/Supplemental source: Expected exact header/);
});
