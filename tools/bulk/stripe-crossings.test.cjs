'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-stripe-billing.js');
const t=KitPack.find(x=>x.id==='stripe-volume-graduated-tier-comparison');
test('Every edge agrees with running the two adjacent quantities separately',()=>{
 const tiers=Array.from({length:100},(_,i)=>[i===99?'inf':(i+1)*7,(31*i)%19,(i*47)%53].join(',')).join('\n');
 const table=t.reviewCsv({quantity:0,tiers}).trim().split('\r\n').slice(1);
 assert.equal(table.length,99);
 const totals=quantity=>t.run({quantity,tiers}).split('\n').slice(0,2).map(s=>BigInt(s.match(/\d+/)[0]));
 for(const row of table){
  const [a,b,v,w,d,g,h,i,drop]=row.split(',');
  assert.equal(BigInt(b),BigInt(a)+1n);
  assert.deepEqual(totals(a),[BigInt(v),BigInt(g)]);
  assert.deepEqual(totals(b),[BigInt(w),BigInt(h)]);
  assert.equal(BigInt(d),BigInt(w)-BigInt(v));
  assert.equal(BigInt(i),BigInt(h)-BigInt(g));
  assert.equal(drop,BigInt(d)<0n?'yes':'no');
 }
});
test('No cliff with offsetting flat fee; exact large number; reject missing final tier',()=>{
 assert.match(t.reviewCsv({quantity:0,tiers:'10,200,0\ninf,100,900'}),/10,11,2000,2000,0,2000,3000,1000,no/);
 assert.match(t.reviewCsv({quantity:0,tiers:'9007199254740993,10,0\ninf,0,0'}),/9007199254740993,9007199254740994,90071992547409930,0,-90071992547409930,/);
 assert.equal(t.reviewCsv({quantity:0,tiers:'inf,100,2'}).trim().split('\n').length,1);
 assert.throws(()=>t.reviewCsv({quantity:1,tiers:'5,1,0'}),/inf/);
});
test('FOCUS example scaled to whole cents per ten GB-months, excluding contract rates',()=>{
 // https://github.com/FinOps-Open-Cost-and-Usage-Spec/FOCUS_Spec/issues/2739
 const s=t.run({quantity:60000,tiers:'5120,23,0\n51200,22,0\ninf,21,0'});
 assert.match(s,/Volume subtotal: 1260000 minor units.\nGraduated subtotal: 1316320 minor units./);
 assert.match(s,/Volume subtotal drops: 2/);
});
