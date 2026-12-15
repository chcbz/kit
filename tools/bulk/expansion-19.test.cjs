'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./exp-commerce.js');
const tools=new Map(globalThis.KitPack.map(t=>[t.id,t]));
const sample=t=>Object.fromEntries(t.fields.map(([id,,v])=>[id,v]));
const amazon=tools.get('amazon-listings-feed-issue-readback');
const ebay=tools.get('ebay-required-aspects-presence-check');

test('Amazon separates two issues on one message, feed-level issues and untrusted associations',()=>{
 const x=sample(amazon),r=JSON.parse(x.report);
 assert.equal(amazon.run(x),amazon.expected);
 r.issues.push({messageId:2,sku:'CHILD',severity:'INFO',message:'do not copy this'},{messageId:2,sku:'OTHER',severity:'ERROR',message:'secret'},{messageId:8,severity:'WARNING',message:'not in batch'});
 r.items=[{sku:'UNRELATED-ITEM',issues:[{severity:'ERROR'}]}];
 const result=amazon.run({...x,report:JSON.stringify(r)});
 assert.match(result,/linked to issues: 1/);
 assert.match(result,/Feed-level \/ unattributed issues: 1 \/ 2/);
 assert.match(result,/different report SKU; not attributed/);
 assert.doesNotMatch(result,/UNRELATED-ITEM|OTHER|secret|do not copy/);
});
test('Amazon verifies seller and receipt ID, observes coverage without inferring silent status',()=>{
 const x=sample(amazon),r=JSON.parse(x.report);
 assert.throws(()=>amazon.run({...x,feed:'different'}),/seller must match/);
 assert.throws(()=>amazon.run({...x,submission:x.submission.replace('DEMO','OTHER')}),/seller must match/);
 assert.throws(()=>amazon.run({...x,submission:x.submission.replace('"messageId":2','"messageId":1')}),/unique positive integer/);
 r.issues=[];r.summary.messagesProcessed=4;
 const result=amazon.run({...x,report:JSON.stringify(r)});
 assert.match(result,/Silence is not a per-message acceptance/);
 assert.match(result,/Coverage alert/);
 assert.match(result,/Summary alert/);
});
test('Amazon CSV counts top-level issues once per linked position, never exposing SKU, ID, code or message',()=>{
 const x=sample(amazon),a=JSON.parse(x.submission),r=JSON.parse(x.report);
 a.messages[0].sku='=private';a.messages[0].messageId=81;
 r.issues.push({messageId:2,severity:'WARNING',message:'private'},
  {messageId:81,severity:'INFO',message:'private'},
  {messageId:81,severity:'INFO',sku:'wrong',message:'private'},
  {messageId:44,severity:'ERROR',message:'private'});
 const read=()=>amazon.reviewCsv({...x,submission:JSON.stringify(a),report:JSON.stringify(r)});
 const header='scope,submission_position,errors,warnings,info\r\n';
 assert.equal(read(),header+'linked,1,0,0,1\r\nlinked,2,1,1,0\r\nfeed_level,,0,1,0\r\nunattributed,,1,0,1\r\n');
 r.issues=[];assert.equal(read(),header);
 r.header.feedId='other';assert.throws(read,/seller must match/);
});
test('eBay uses exact localized names and ignores value enforcement and optional fields',()=>{
 const x=sample(ebay);
 assert.equal(ebay.run(x),ebay.expected);
 assert.match(ebay.run({...x,items:x.items.replace('Desk lamp','0').replace('Brand\tDemo Works','brand\tDemo Works')}),/missing or blank "Brand", "Type"/);
 assert.match(ebay.run({...x,items:x.items.split('\n')[0]+'\nA-00\t\t'}),/missing or blank "Brand", "Type"/);
 assert.throws(()=>ebay.run({...x,items:x.items+'\nA-02\tType\tduplicate'}),/one row per listing\/aspect/);
 assert.throws(()=>ebay.run({...x,taxonomy:x.taxonomy.replace('true','"true"')}),/boolean aspectRequired/);
 assert.match(ebay.run({...x,taxonomy:x.taxonomy.replace('{"aspectRequired":true}','{}')}),/without a requirement flag \(not evaluated\): 1/);
 assert.match(ebay.run({...x,taxonomy:x.taxonomy.replaceAll('true','false')}),/not a publication check/);
});
test('reformatted marketplace JSON retains example equivalence',()=>{
 const x=sample(amazon),r=JSON.parse(x.report);
 assert.equal(amazon.normalizeRawExample('report',JSON.stringify({summary:r.summary,issues:r.issues,header:r.header},null,2)),amazon.normalizeRawExample('report',x.report));
 const {taxonomy}=sample(ebay);
 assert.equal(ebay.normalizeRawExample('taxonomy',JSON.stringify(JSON.parse(taxonomy),null,2)),ebay.normalizeRawExample('taxonomy',taxonomy));
});
