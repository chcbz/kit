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
test('a reciprocal pair can disagree on x-default even with zero missing returns',()=>{
 const {splitDefault,sharedDefault}=tool.quickDemos;
 const result=tool.run(splitDefault);
 assert.match(result,/missing return: 0;[\s\S]*Page 1 ↔ page 2: different x-default targets/);
 assert.equal(result.match(/different x-default targets/g).length,1);
 assert.doesNotMatch(tool.run(sharedDefault),/x-default/);
 assert(tool.isFictionalRun(splitDefault));
 assert(tool.isFictionalRun({urls:sharedDefault.urls.replaceAll('\n','\r\n')}));
 assert(!tool.isFictionalRun({urls:splitDefault.urls.replaceAll('example.invalid','private.invalid')}));
});
test('compare optional fallback annotations once per reciprocal pair, not across unrelated pages',()=>{
 const pair=[[a,'en',a],[a,'fr',c],[c,'fr',c],[c,'en',a]];
 assert.doesNotMatch(run(...pair),/x-default/);
 assert.match(run(...pair,[c,'X-DEFAULT',a]),/only page 2 declares x-default/);
 assert.match(run(...pair,[a,'x-default',a]),/only page 1 declares x-default/);
 assert.doesNotMatch(run(...pair,[a,'x-default',a],[c,'x-default',a],[b,'x-default',b]),/x-default/);
 const split=run(...pair,[a,'x-default',a],[c,'x-default',c]);
 assert.doesNotMatch(split,/private.invalid|other.invalid/);
 assert.doesNotMatch(run([a,'en',a],[a,'fr',c],[a,'x-default',a],[c,'fr',c]),/x-default/);
 const two=run(...pair,[a,'x-default',a],[a,'x-default',c],[c,'x-default',a]);
 assert.match(two,/conflicting labels: 1/);
 assert.doesNotMatch(two,/different x-default|only page/);
});
