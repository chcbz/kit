'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./exp-print.js');
const tools=new Map(globalThis.KitPack.map(t=>[t.id,t]));
const fields=t=>Object.fromEntries(t.fields.map(([id,,sample])=>[id,sample]));

test('barcode quiet zones preserve side-specific limits and exact millimetres',()=>{
 const t=tools.get('linear-barcode-quiet-zone-proof'),x=fields(t);
 assert.equal(t.run(x),t.expected);
 assert.match(t.run({...x,left:'3.630',right:'2.309'}),/Left: .*meets supplied minimum\nRight: .*0.001 mm short/);
 assert.throws(()=>t.run({...x,module:'0'}),/must be positive/);
 assert.throws(()=>t.run({...x,minLeft:'0.5'}),/whole number/);
});

test('same-width bwip-js EAN-13 samples differ at the exact left minimum',()=>{
 const t=tools.get('linear-barcode-quiet-zone-proof');
 assert.equal(t.run(t.quickDemos.ean13Symmetric),
  'Left: 2.286 mm measured; 2.794 mm required; 0.508 mm short\nRight: 2.371 mm measured; 1.778 mm required; meets supplied minimum');
 assert.equal(t.run(t.quickDemos.ean13Redistributed),
  'Left: 2.794 mm measured; 2.794 mm required; meets supplied minimum\nRight: 1.863 mm measured; 1.778 mm required; meets supplied minimum');
 assert.equal(t.isFictionalRun({...t.quickDemos.ean13Redistributed,left:'2.7940',uncertainty:''}),true);
 assert.equal(t.isFictionalRun({...t.quickDemos.ean13Redistributed,left:'2.700'}),false);
});

test('creep respects both anchors and uses half the spread creep for each page',()=>{
 const t=tools.get('saddle-stitch-creep-shift-table'),x=fields(t);
 assert.equal(t.run(x),t.expected);
 assert.match(t.run({sheets:'4',creep:'24'}),/Anchor: innermost\nSheet 1: 12 pt per page away from the spine.*\nSheet 2: 8 pt per page away from the spine.*\nSheet 3: 4 pt per page away from the spine.*\nSheet 4: 0 pt per page/);
 assert.match(t.run({sheets:'4',creep:'0'}),/Anchor: no shift/);
 assert.match(t.run({sheets:'4',creep:'-1'}),/Sheet 2: 0.167 pt/);
 assert.throws(()=>t.run({sheets:'1',creep:'12'}),/no creep steps/);
});

test('barcode measurement bound checks both margin and module; equality is inclusive',()=>{
 const t=tools.get('linear-barcode-quiet-zone-proof'),x=fields(t);
 assert.equal(t.run({...x,uncertainty:''}),t.expected);
 assert.equal(t.run({...x,uncertainty:'0.02'}),
  'Left: 3.48–3.52 mm possible margin; 3.41–3.85 mm possible requirement; inconclusive; remeasure before deciding\nRight: 2.98–3.02 mm possible margin; 2.17–2.45 mm possible requirement; meets supplied minimum across bounds');
 assert.match(t.run({...x,left:'3.870',right:'0',uncertainty:'0.02'}),/Left: .*meets supplied minimum across bounds\nRight: 0–0.02 mm .*short across bounds/);
 assert.match(t.run({...x,left:'3.390',uncertainty:'0.02'}),/^Left: .*inconclusive/);
 assert.match(t.run({...x,left:'3.389',uncertainty:'0.02'}),/^Left: .*short across bounds/);
 assert.throws(()=>t.run({...x,uncertainty:'0.33'}),/smaller than the measured module/);
});
