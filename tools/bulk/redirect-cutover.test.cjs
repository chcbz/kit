'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-http-delivery.js');
const t=KitPack.find(x=>x.id==='http-redirect-captured-hop-linkage-review');
const {approvedProduct,wrongHome}=t.quickDemos;
test('both complete chains end in 200 but only the approved one matches',()=>{
 for(const sample of [approvedProduct,wrongHome]){
   assert.match(t.run(sample),/301 then final 200/);
   assert(t.isFictionalRun(sample));
 }
 assert.match(t.run(approvedProduct),/URL matches/);
 assert.match(t.run(wrongHome),/URL differs/);
 assert.doesNotMatch(t.run({data:wrongHome.data}),/Approved destination/);
});
test('compare HTTP requests, not fragments, contents or status',()=>{
 const check=(url,approved)=>t.run({data:JSON.stringify([{url,status:404}]),approved});
 assert.match(check('https://A.test:443/r#x','https://a.test/r#y'),/404[\s\S]*URL matches/);
 for(const s of ['/r/','/R','/r?q=1','/r?y=2&x=1'])
   assert.match(check('https://a.test/r'+(s.includes('y=')?'?x=1&y=2':''),'https://a.test'+s),/URL differs/);
 for(const u of ['/r','file:///r','https://u:p@a.test/','https://a.test/%xx',' '])
   assert.throws(()=>check('https://a.test/',u),/approved HTTP/);
});
test('incomplete chain does not compare, report never echoes URL values',()=>{
 const rows=JSON.parse(approvedProduct.data);
 rows[0].location='/private';
 for(const input of [rows,rows.slice(0,1)]){
   const out=t.run({data:JSON.stringify(input),approved:'https://shop.invalid/?private=secret'});
   assert.match(out,/not checked/);
   assert.doesNotMatch(out,/private|secret|shop.invalid/);
 }
});
