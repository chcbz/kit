'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const pack=vm.runInNewContext(fs.readFileSync(require.resolve('./free-csv-delivery-handoff.js'),'utf8')+';KitPack',{TextEncoder,TextDecoder,URL});
const tool=pack.find(t=>t.id==='pandas-merge-null-key-preview');
const base=Object.fromEntries(tool.fields.map(([k,,v])=>[k,v]));
test('missing-key counts only: unmatched, matched, multiplied, neither side',()=>{
 assert.equal(tool.run(base),tool.expected);
 for(const [l,r] of [[2,0],[0,3],[2,1],[1,2],[2,2],[0,0],[4999,4999]]){
  const file=n=>'key,value\n'+(',private\n'.repeat(n)||'ok,private\n');
  const input={...base,left:file(l),right:file(r)};
  const out=tool.run(input);
  assert.ok(out.includes('Matched null-key pairs: '+(l*r)+'.'));
  assert.ok(out.includes('left_anti: '+(r?0:l)+'; right_anti: '+(l?0:r)+'.'));
  assert.doesNotMatch(out+tool.reviewCsv(input),/private/);
 }
});
test('anti examples are excluded from usage and respect explicit missing markers',()=>{
 for(const [k,expected] of [['unmatchedNull',2],['matchedNull',0],['repeatedNull',0]]){
  const x={...base,...tool.quickDemos[k]};
  assert.ok(tool.isFictionalRun(x));
  assert.ok(tool.run(x).includes('left_anti: '+expected+';'));
  assert.match(tool.run({...x,rightMarkers:'[]'}),/left_anti: 2;/);
 }
});
test('the 5000-record limit includes the header',()=>{
 assert.throws(()=>tool.run({...base,left:'key,value\n'+',x\n'.repeat(5000)}),/5,000 records/);
});
