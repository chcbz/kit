'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(__dirname+'/free-http-delivery.js','utf8')+'\nglobalThis.KitPack',{URL})
  .find(t=>t.id==='sitemap-redirect-canonical-capture-check');
const header='listed_url\tfirst_status\tfinal_url\tcanonical_url';
const a='https://private.invalid/a?secret=secret-marker';
const b='https://private.invalid/b';
const c='https://private.invalid/c';
const d='https://private.invalid/d';
const run=(urls,rows)=>tool.run({urls,capture:header+'\n'+rows.join('\n')});
test('one sample demonstrates the exact offline handoff result',()=>{
 const sample=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
 assert.equal(tool.run(sample),tool.expected);
});
test('keeps review, unverified, duplicate and capture-only observations separate',()=>{
 const result=run([a,b,c,b].join('\n'),[`${a}\t200\t\t`,`${b}\t404\t\t`,`${d}\t200\t\t${d}`]);
 assert.match(result,/^Match: 0; review: 2; not verified: 2; capture-only URLs: 1\./);
 assert.match(result,/no canonical URL supplied[\s\S]*HTTP 404[\s\S]*no matching capture[\s\S]*duplicate of sitemap row 2/);
 assert.doesNotMatch(result,/private\.invalid|secret-marker/);
});
test('treats a changed final URL as a review and retains trailing slash and query differences',()=>{
 const result=run([a,b,c].join('\n'),[`${a}\t200\t\t${a.replace('secret-marker','other')}`,`${b}\t200\t\t${b}/`,`${c}\t200\t${b}\t`]);
 assert.match(result,/^Match: 0; review: 3; not verified: 0[\s\S]*changed final URL/);
});
test('does not silently choose from ambiguous or partial table rows',()=>{
 assert.throws(()=>run(a,[`${a}\t200\t\t${a}`,`${a}\t301\t${b}\t`]),/Capture line 3: repeated/);
 assert.throws(()=>run(a,[`${a}\t200\t`]),/four tab-separated cells/);
 assert.throws(()=>run(a+'#fragment',[]),/Sitemap row 1/);
 assert.throws(()=>run(a,[`${a}\t200\t\t/canonical`]),/Capture line 2: use an absolute/);
});
test('handoff roles distinguish the old redirect from the new URL with a wrong canonical',()=>{
 const fixture=tool.migrationFixture;
 assert.match(tool.run(fixture),/^Match: 1; review: 1; not verified: 0; capture-only URLs: 1\.\nSitemap row 1 \/ capture line 3: declared canonical differs/);
 assert.equal(tool.reviewCsv(fixture),'sitemap_row,capture_line,issue_code\r\n1,3,canonical_mismatch\r\n,2,capture_only\r\n');
 const fixed={urls:fixture.urls,capture:fixture.fixed};
 assert.match(tool.run(fixed),/^Match: 2; review: 0; not verified: 0; capture-only URLs: 1/);
 assert.equal(tool.reviewCsv(fixed),'sitemap_row,capture_line,issue_code\r\n,2,capture_only\r\n');
 assert.ok(tool.isFictionalRun(fixture)&&tool.isFictionalRun(fixed));
});
test('the CSV omits URLs and reports missing and unmatched evidence independently',()=>{
 const out=tool.reviewCsv({urls:a+'\n'+b+'\n'+b,capture:header+'\n'+b+'\t200\t\t\n'+c+'\t200\t\t'+c});
 assert.equal(out,'sitemap_row,capture_line,issue_code\r\n1,,missing_capture\r\n2,2,missing_canonical\r\n3,,duplicate_sitemap_url\r\n,3,capture_only\r\n');
 assert.doesNotMatch(out,/private|secret/);
});
test('approved omission is separate from an incidental captured redirect',()=>{
 const input=tool.quickDemos.coverage;
 assert.match(tool.run(input),/^Match: 1; review: 0; not verified: 0; capture-only URLs: 1\.\nRequired URLs: 2; listed: 1; not listed: 1\.\nRequired line 2 \/ capture line 3/);
 assert.equal(tool.reviewCsv(input),'sitemap_row,capture_line,issue_code,required_line\r\n,4,capture_only,\r\n,3,required_url_not_listed,2\r\n');
 assert.ok(tool.isFictionalRun(input));
 assert.ok(!tool.isFictionalRun({...input,required:a}));
 const listed={...input,urls:input.required};
 assert.match(tool.run(listed),/Match: 2[\s\S]*Required URLs: 2; listed: 2; not listed: 0/);
 assert.doesNotMatch(tool.reviewCsv(listed),/required_url_not_listed/);
});
test('a required URL can be absent from both files and the private URL stays out of output',()=>{
 const input={urls:b,capture:header+'\n'+b+'\t200\t\t'+b,required:a};
 assert.match(tool.run(input),/Required line 1 \(no saved capture\)/);
 assert.equal(tool.reviewCsv(input),'sitemap_row,capture_line,issue_code,required_line\r\n,,required_url_not_listed,1\r\n');
 assert.doesNotMatch(tool.run(input)+tool.reviewCsv(input),/private|secret/);
 assert.throws(()=>tool.run({...input,required:a+'\n'+a}),/Required line 2: repeated/);
});
