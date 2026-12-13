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
  'Left: 27 px measured; 33 px required; 6 px short\nRight: 28 px measured; 21 px required; meets supplied minimum\nFixed width: shift the symbol right 6 px without scaling. New margins: 33 px left, 22 px right. Remeasure the proof.\nImage proportions only; printed size and scanning were not verified.');
 assert.equal(t.run(t.quickDemos.ean13Redistributed),
  'Left: 33 px measured; 33 px required; meets supplied minimum\nRight: 22 px measured; 21 px required; meets supplied minimum\nImage proportions only; printed size and scanning were not verified.');
 assert.equal(t.isFictionalRun({...t.quickDemos.ean13Redistributed,left:'33.0',uncertainty:''}),true);
 assert.equal(t.isFictionalRun({...t.quickDemos.ean13Redistributed,left:'32'}),false);
 assert.equal(t.isFictionalRun({unit:'mm',module:'0.254',left:'2.7940',right:'1.863',minLeft:'11',minRight:'7',uncertainty:''}),true);
});

test('barcode lengths accept leading-dot decimals without changing exact comparisons',()=>{
 const t=tools.get('linear-barcode-quiet-zone-proof');
 const x={module:'.33',left:'.99',right:'.65',minLeft:'3',minRight:'2',uncertainty:'.001'};
 for(const unit of ['mm','px']){
  assert.equal(t.run({...x,unit}),t.run({...x,unit,module:'0.33',left:'0.99',right:'0.65',uncertainty:'0.001'}));
  assert.match(t.run({...x,unit,uncertainty:''}),/^Left: .*meets supplied minimum\nRight: .*short/);
 }
 assert.throws(()=>t.run({...x,module:'.0001'}),/up to three decimal/);
 assert.throws(()=>t.run({...x,module:'-.33'}),/up to three decimal/);
 assert.throws(()=>t.run({...x,minLeft:'.3'}),/whole number/);
});

test('raster quiet zones use native pixels and do not infer physical size',()=>{
 const t=tools.get('linear-barcode-quiet-zone-proof');
 const bad={unit:'px',module:'3',left:'27',right:'28',minLeft:'11',minRight:'7',uncertainty:''};
 assert.equal(t.run(bad),'Left: 27 px measured; 33 px required; 6 px short\nRight: 28 px measured; 21 px required; meets supplied minimum\nFixed width: shift the symbol right 6 px without scaling. New margins: 33 px left, 22 px right. Remeasure the proof.\nImage proportions only; printed size and scanning were not verified.');
 assert.equal(t.isFictionalRun(bad),true);
 assert.equal(t.isFictionalRun({...bad,left:'32'}),false);
 assert.match(t.run({...bad,left:'33',right:'22'}),/^Left: 33 px measured; 33 px required; meets supplied minimum/);
 assert.match(t.run({...bad,left:'33',right:'22',uncertainty:'0.5'}),/^Left: .*inconclusive/);
 assert.throws(()=>t.run({...bad,unit:'pt'}),/Choose millimetres or pixels/);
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

test('quiet margins conserve width and respect whole pixels and uncertainty',()=>{
 const t=tools.get('linear-barcode-quiet-zone-proof');
 const run=(left,right,uncertainty='0')=>t.run({...t.quickDemos.ean13Symmetric,left,right,uncertainty});
 assert.match(run('34','20'),/shift the symbol left 1 px .*33 px left, 21 px right/);
 assert.match(run('32.1','22'),/shift the symbol right 1 px .*33.1 px left, 21 px right/);
 assert.match(run('33.4','20.6'),/No whole-pixel shift fits/);
 assert.match(run('32','20.999'),/Total clear space is 1.001 px short/);
 assert.match(run('30','23'),/Shifting alone cannot fit/);
 assert.doesNotMatch(run('33','21'),/Fixed width|Shifting/);
 assert.doesNotMatch(run('27','28','0.1'),/Fixed width|Shifting/);
});
