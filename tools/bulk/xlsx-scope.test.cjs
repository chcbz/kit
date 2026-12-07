'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-sheet-handoff.js');
const t=KitPack.find(x=>x.id==='xlsx-defined-name-scope-review'),cap=(sheets,names)=>JSON.stringify({sheets,names});
test('tab reorder with adjusted indices retains both locally scoped names',()=>{
 const baseline=cap(['Orders','Archive'],[['Qty','0'],['Qty','1'],['Tax',null]]);
 const current=cap(['Archive','Orders'],[['qty','+01'],['Qty','0'],['Tax',null]]);
 assert.match(t.run({current,baseline}),/Findings: 0/);
 assert.equal(t.reviewCsv({current,baseline}),'side,defined_name_position,sheet_position,issue_code\r\n');
});
test('flat imports are different scopes; global and local names do not collide',()=>{
 const baseline=cap(['=PrivateSheet'],[['PrivateName','0'],['PrivateName',null]]);
 const current=cap(['=PrivateSheet'],[['PrivateName',null],['Alias','0'],['aLIAS','0'],['Broken','1'],['Broken2','-1']]);
 const out=t.reviewCsv({current,baseline});
 assert.match(out,/current,4,,sheet_index_out_of_bounds/);
 assert.match(out,/current,5,,invalid_local_sheet_id/);
 assert.match(out,/current,2,1,duplicate_name_in_scope/);
 assert.match(out,/baseline,1,1,scope_absent_in_current/);
 assert.doesNotMatch(out,/Private|Alias|=/);
 assert.throws(()=>t.run({current,baseline:'invalid-baseline'}),/unambiguous/);
 assert.match(t.run({current}),/No baseline supplied/);
});
test('rejects ambiguous ASCII labels but treats distinct Unicode as exact',()=>{
 assert.throws(()=>t.run({current:cap(['Order','order'],[])}),/unambiguous/);
 const current=cap(['Σ'],[['Σ','0'],['σ','0']]);
 assert.match(t.run({current}),/Findings: 0/);
});
