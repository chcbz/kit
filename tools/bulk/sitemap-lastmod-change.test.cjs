'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(__dirname+'/free-http-delivery.js','utf8')+'\nglobalThis.KitPack',{URL})
  .find(t=>t.id==='sitemap-lastmod-change-review');
const row=(url,value)=>'https://private.invalid/'+url+'\t'+value;
const tsv=(...rows)=>['url\tlastmod',...rows].join('\n');
const run=(before,after,unchanged='')=>tool.run({before,after,unchanged});
test('fixture distinguishes uniform churn from unchanged-page evidence',()=>{
 assert.equal(tool.run(Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]))),tool.expected);
 assert.doesNotMatch(run(tsv(row('a','2026-10-01')),tsv(row('a','2026-12-01'))),/Every shared URL/);
});
test('compares timestamp instants across offsets without truncating fractional seconds',()=>{
 assert.match(run(tsv(row('a','2026-10-02T00:00:00.125+02:00')),tsv(row('a','2026-10-01T22:00:00.125Z'))),/changed comparable dates: 0/);
 assert.match(run(tsv(row('a','2026-10-02T00:00:00.125000002+02:00')),tsv(row('a','2026-10-01T22:00:00.125000001Z'))),/changed comparable dates: 1[\s\S]*moved backward/);
});
test('does not equate a date with a timestamp, parse invalid dates, or count both-absent as churn',()=>{
 const result=run(tsv(row('a','2026-02-28'),row('b','2026-02-29'),row('c','')),tsv(row('a','2026-02-28T00:00Z'),row('b','2026-03-02'),row('c','')));
 assert.match(result,/changed comparable dates: 0; not comparable: 2[\s\S]*without lastmod in either snapshot: 1/);
 assert.equal(tool.validateLastmod('2024-02-29'),true);
 for(const invalid of ['2026-02-29','2026-01-01T12:00','2026-11-31','2026-01-01T24:01Z','2026-01-01T12:00+02:70'])
   assert.equal(tool.validateLastmod(invalid),false,invalid);
});
test('does not equate added or deleted URLs; reports only positions and rejects duplicate rows',()=>{
 const report=run(tsv(row('a','2026-10-01'),row('gone','2026-10-01')),tsv(row('a','2026-10-02'),row('added','2026-10-02')),'https://private.invalid/a');
 assert.match(report,/changed despite unchanged evidence: 1[\s\S]*Before-only URLs: 1; after-only URLs: 1/);
 assert.doesNotMatch(report,/private\.invalid/);
 assert.throws(()=>run(tsv(row('a',''),row('a','')),tsv(row('a',''))),/Before line 3: repeated/);
});

test('clean builds distinguish lost dates, older dates and absent URLs without echoing targets',()=>{
 const {rollback,restored}=tool.quickDemos;
 assert.match(tool.run(rollback),/dates removed: 1; dates added: 0; moved backward: 1/);
 assert.equal(tool.reviewCsv(rollback),'before_row,after_row,change_code\r\n2,2,lastmod_removed\r\n3,3,lastmod_older\r\n');
 assert.equal(tool.reviewCsv(restored),'before_row,after_row,change_code\r\n');
 assert(tool.isFictionalRun(restored));
 const before=tsv(row('gone',''),row('a',''),row('b','2026-01-01'),row('c','invalid'));
 const after=tsv(row('b','2026-01-02'),row('a','2026-01-02'),row('c',''),row('new',''));
 const result=tool.reviewCsv({before,after,unchanged:'https://private.invalid/b'});
 assert.equal(result.split('\r\n').slice(1).join('|'),'2,,url_removed|4,2,lastmod_advanced|4,2,changed_on_unchanged_page|3,3,lastmod_added|5,4,not_comparable|,5,url_added|');
});

test('reports exact rollback sizes, separates mixed precision and omits equal instants',()=>{
 const {offsets,rollback}=tool.quickDemos;
 assert.ok(tool.isFictionalRun(offsets));
 assert.equal(tool.reviewCsv(offsets),'before_row,after_row,change_code\r\n3,3,lastmod_older\r\n4,4,not_comparable\r\n');
 assert.match(tool.run(offsets),/backward by 0\.000000001 seconds[\s\S]*date vs timestamp/);
 assert.match(tool.run(rollback),/backward by 8 calendar days/);
 const back=(a,b)=>run(tsv(row('x',a)),tsv(row('x',b)));
 assert.match(back('2024-03-01','2024-02-29'),/by 1 calendar day\./);
 assert.match(back('2026-12-10T00:00:00Z','2026-12-09T23:59:59Z'),/by 1 second\./);
 assert.match(back('2026-12-10T00:00:00Z','2026-12-09T23:59:58.75Z'),/by 1\.25 seconds\./);
});
