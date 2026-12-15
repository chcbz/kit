'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-stripe-billing.js');
const t=KitPack.find(x=>x.id==='stripe-invoice-line-page-handoff');
const {earlierFinal,earlierMore,repeatedLines}=t.quickDemos;
const rows=x=>t.reviewCsv(x).trim().split('\r\n').slice(1);
test('cursor alone cannot override a final response; incomplete evidence never produces position pairs',()=>{
 assert.equal(earlierFinal.before.replace('false','true'),earlierMore.before);
 assert.deepEqual(rows(earlierFinal),['earlier_final,,']);
 assert.deepEqual(rows(earlierMore),['no_overlap_last,,']);
 assert.deepEqual(rows({...earlierMore,after:earlierMore.after.replace('false','true')}),['no_overlap_more,,']);
 assert.deepEqual(rows({...earlierMore,after:t.emptyExample}),['empty_following,,']);
 assert.deepEqual(rows({...repeatedLines,cursor:'il_private'}),['cursor_mismatch,,']);
 assert.throws(()=>rows({...earlierMore,after:earlierMore.after.replaceAll('in_KitDemo','in_Private')}),/different invoices/);
});
test('pair 1-based positions in following-page order, never invoice or line IDs',()=>{
 assert.deepEqual(rows(repeatedLines),['overlap,2,1','overlap,1,2']);
 const lines=JSON.parse(earlierMore.before);
 lines.data=Array.from({length:100},(_,i)=>({object:'line_item',id:'il_private'+i}));
 const before=JSON.stringify(lines);
 lines.data.reverse();
 const out=rows({before,cursor:'il_private99',after:JSON.stringify(lines)});
 assert.deepEqual(out,Array.from({length:100},(_,i)=>'overlap,'+(100-i)+','+(i+1)));
 for(const sample of Object.values(t.quickDemos))assert(t.isFictionalRun(sample));
});
