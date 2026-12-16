'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const measure=require('./barcode-png-row.js');
const strip=s=>Uint8Array.from([...s.repeat(3)].flatMap(x=>x==='X'?[0,0,0,255]:[255,255,255,255]));
test('native pixels and unequal margins',()=>{
 const s='..XXX..XX.XXXX....';
 assert.deepEqual(measure(strip(s),s.length),{left:2,right:4,module:2,bars:3});
});
test('do not invent margins at the image edges',()=>{
 assert.deepEqual(measure(strip('XX.XX.X'),7),{left:0,right:0,module:1,bars:3});
});
test('require a consistent opaque black/white strip',()=>{
 for(const i of [0,1,3]){const a=strip('X.X.X');a[i]=128;assert.throws(()=>measure(a,5),/opaque/);}
 const a=strip('X.X.X');a.fill(255,20,24);assert.throws(()=>measure(a,5),/differ/);
 assert.throws(()=>measure(strip('.....'),5),/Too few/);
});
