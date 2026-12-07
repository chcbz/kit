'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./exp-print.js');
const tools=new Map(globalThis.KitPack.map(t=>[t.id,t]));
const values=t=>Object.fromEntries(t.fields.map(([k,,v])=>[k,v]));

test('IIIF ratio compares relatively and includes the exact threshold',()=>{
 const t=tools.get('iiif-full-canvas-ratio-review'),x=values(t);
 assert.equal(t.run(x),t.expected);
 const sizes=x.sizes.split('\n')[0]+'\nA\t1000\t1000\t1001\t1000\nB\t1000\t1000\t999\t1000';
 assert.match(t.run({tolerance:'0.1',sizes}),/Ratio mismatches: 0/);
 assert.match(t.run({tolerance:'0.09',sizes}),/Ratio mismatches: 2/);
 assert.throws(()=>t.run({tolerance:'0',sizes:sizes+'\nB\t1000\t1000\t0\t1000'}),/unique canvas ID/);
 assert.throws(()=>t.run({...x,tolerance:'10.01'}),/Tolerance/);
});

test('EPUB comparison keeps exact positions, repeated IDs, and case',()=>{
 const t=tools.get('epub-body-reading-order-handoff'),x=values(t);
 assert.equal(t.run(x),t.expected);
 assert.match(t.run({planned:'\ufeffchapter1\r\nchapter2\r\nchapter1',delivered:'chapter1\nchapter2\nchapter1'}),/Positions to review: 0/);
 assert.match(t.run({planned:'chapter1\nchapter1',delivered:'Chapter1'}),/Position 2: missing "chapter1"/);
 assert.throws(()=>t.run({planned:'chapter1 ',delivered:'chapter1'}),/surrounding whitespace/);
});
test('EPUB exceptions export positions and types only, and validate the same inputs',()=>{
 const t=tools.get('epub-body-reading-order-handoff'),header='reading_position,issue\r\n';
 assert.equal(t.reviewCsv(values(t)),header+'2,mismatch\r\n3,mismatch\r\n4,extra\r\n');
 assert.equal(t.reviewCsv({planned:'chapter-1\n\n=private-id\nlast',delivered:'chapter-1\n=private-id'}),header+'3,missing\r\n');
 assert.equal(t.reviewCsv({planned:'=private-id',delivered:'=private-id'}),header);
 assert.throws(()=>t.reviewCsv({planned:'chapter1 ',delivered:'chapter1'}),/surrounding whitespace/);
});
