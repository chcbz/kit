'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
require('../bulk/print.js');
const tool=globalThis.KitPack.find(t=>t.id==='booklet-sheet-pairs');
const run=(pages,sheet)=>tool.run({pages:String(pages),sheet:String(sheet)});
const rows=n=>run(n,0).split('\n').slice(3,-1).map(r=>r.split('\t').map(Number));
test('16-page nested sheet handoff, outer to inner; existing single sheet unchanged',()=>{
 a.deepEqual(rows(16),[[1,16,1,2,15],[2,14,3,4,13],[3,12,5,6,11],[4,10,7,8,9]]);
 a.equal(run(16,2),tool.expected);a.match(run(16,0),/Not printer feed order/);
});
test('all padded positions appear exactly once, opposing pages sum to N+1',()=>{
 for(let n=4;n<=256;n+=4){const all=rows(n),p=[];for(const [i,l,r,bl,br] of all){a.equal(l+r,n+1);a.equal(bl+br,n+1);a.equal(l,n+2-2*i);p.push(l,r,bl,br);}a.deepEqual(p.sort((a,b)=>a-b),Array.from({length:n},(_,i)=>i+1));}
});
test('full-list limit applies only to export; never silently pad or truncate',()=>{
 for(const [p,i] of [[260,0],[15,0],[16,5],[0,0],[16,-1],[16,'']])a.throws(()=>run(p,i));
 a.match(run(260,65),/132 \| 129/);
});
