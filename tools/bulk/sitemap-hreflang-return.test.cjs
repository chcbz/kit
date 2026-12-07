'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(__dirname+'/free-http-delivery.js','utf8')+'\nglobalThis.KitPack',{URL})
  .find(t=>t.id==='sitemap-hreflang-return-link-check');
const a='https://private.invalid/en/',b='https://private.invalid/zh/',c='https://other.invalid/fr/';
const run=(...rows)=>tool.run({urls:'page_url\threflang\talternate_url\n'+rows.map(row=>row.join('\t')).join('\n')});
test('works through a missing return and an unobserved target separately',()=>{
 assert.equal(tool.run({urls:tool.fields[0][2]}),tool.expected);
 assert.match(run([a,'en',a],[a,'zh-CN',b],[b,'',''],[c,'','']),
  /^Pages: 3; missing self: 1; missing return: 1; return\/target label review: 0; not verified: 0/);
});
test('correct reciprocal labels and x-default do not trigger a finding',()=>{
 assert.match(run([a,'en',a],[a,'x-default',a],[a,'zh-CN',b],[b,'zh-cn',b],[b,'en',a],[b,'x-default',a]),
  /^Pages: 2; missing self: 0; missing return: 0; return\/target label review: 0; not verified: 0; conflicting labels: 0/);
});
test('does not infer annotations for unrelated monolingual pages',()=>{
 assert.match(run([a,'',''],[b,'','']),/^Pages: 2; missing self: 0[\s\S]*No hreflang alternates/);
});
test('pairs with swapped labels are a review and each conflicting label is counted once',()=>{
 const report=run([a,'en',a],[a,'en',b],[a,'en',b],[b,'zh-CN',b],[b,'fr',a]);
 assert.match(report,/missing return: 0; return\/target label review: 2; not verified: 0; conflicting labels: 1/);
 assert.doesNotMatch(report,/private\.invalid/);
});
test('does not infer a relative URI, accept only one field blank, or match a slash difference',()=>{
 assert.throws(()=>run([a,'zh','/zh']),/absolute HTTP/);
 assert.throws(()=>run([a,'zh','']),/absolute HTTP/);
 assert.match(run([a,'en',a],[a,'zh',b.slice(0,-1)],[b,'zh',b]),/not verified: 1/);
});
